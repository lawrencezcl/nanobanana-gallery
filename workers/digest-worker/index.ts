/**
 * BananaGallery.art — Scheduled Cloudflare Cron Email Digest Worker
 *
 * Runs daily at 01:00 UTC (09:00 UTC+8):
 *   1. Reads confirmed subscribers from Cloudflare D1 (`bananagallery-db`).
 *   2. Filters subscribers due for `daily` (every day) or `weekly` (Mondays / >=6.5d) digest.
 *   3. Fetches live curated category prompt index from `https://bananagallery.art/data/seo-category-links.json`.
 *   4. Renders personalized HTML + text digest per subscriber's selected topics & language.
 *   5. Sends via configured outbound mail transport:
 *        - Resend API (`RESEND_API_KEY`) — recommended for custom domain `digest@bananagallery.art`
 *        - Brevo API (`BREVO_API_KEY`) — 300 free emails/day
 *        - Custom HTTP SMTP Relay (`SMTP_RELAY_URL` + `SMTP_RELAY_TOKEN`)
 *   6. Updates `last_sent_at`, `digest_count`, and records auditable run stats in `digest_runs`.
 */

import {
  buildDigestEmailContent,
  isSubscriberDueForDigest,
  normalizeSubscriptionFrequency,
  normalizeSubscriptionTopics,
  selectDigestPromptsForTopics,
  type DigestCatalogIndex,
  type DigestFrequency,
} from '../../src/lib/subscriptionLogic';

interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<{ success: boolean }>;
}

interface D1Database {
  prepare: (query: string) => D1PreparedStatement;
}

interface DigestWorkerEnv {
  DB: D1Database;
  APP_URL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  BREVO_API_KEY?: string;
  SMTP_RELAY_URL?: string;
  SMTP_RELAY_TOKEN?: string;
  DIGEST_CRON_SECRET?: string;
}

interface SubscriberRow {
  id: string;
  email: string;
  lang: string;
  status: string;
  topics_json: string | null;
  frequency: string | null;
  pref_token: string | null;
  unsub_token: string;
  last_sent_at: string | null;
  digest_count: number | null;
}

function parseFromHeader(from: string): { name: string; email: string } {
  const m = /^(.+?)\s*<([^>]+)>$/.exec(from.trim());
  if (m) return { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() };
  return { name: 'BananaGallery.art', email: from.trim() || 'digest@bananagallery.art' };
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function detectMailProvider(env: DigestWorkerEnv): 'resend' | 'brevo' | 'smtp_relay' | 'dry_run' {
  if (env.RESEND_API_KEY && env.RESEND_API_KEY.trim()) return 'resend';
  if (env.BREVO_API_KEY && env.BREVO_API_KEY.trim()) return 'brevo';
  if (env.SMTP_RELAY_URL && env.SMTP_RELAY_URL.trim()) return 'smtp_relay';
  return 'dry_run';
}

async function sendDigestEmail(
  env: DigestWorkerEnv,
  params: {
    to: string;
    subject: string;
    html: string;
    text: string;
    unsubUrl: string;
  },
): Promise<{ ok: boolean; provider: string; error?: string }> {
  const from = env.RESEND_FROM || 'BananaGallery.art <digest@bananagallery.art>';
  const parsedFrom = parseFromHeader(from);

  if (env.RESEND_API_KEY && env.RESEND_API_KEY.trim()) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
        headers: {
          'List-Unsubscribe': `<${params.unsubUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      return { ok: false, provider: 'resend', error: `HTTP ${res.status}: ${errTxt.slice(0, 140)}` };
    }
    return { ok: true, provider: 'resend' };
  }

  if (env.BREVO_API_KEY && env.BREVO_API_KEY.trim()) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: parsedFrom.name, email: parsedFrom.email },
        to: [{ email: params.to }],
        subject: params.subject,
        htmlContent: params.html,
        textContent: params.text,
        headers: {
          'List-Unsubscribe': `<${params.unsubUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      return { ok: false, provider: 'brevo', error: `HTTP ${res.status}: ${errTxt.slice(0, 140)}` };
    }
    return { ok: true, provider: 'brevo' };
  }

  if (env.SMTP_RELAY_URL && env.SMTP_RELAY_URL.trim()) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (env.SMTP_RELAY_TOKEN) {
      headers.Authorization = `Bearer ${env.SMTP_RELAY_TOKEN.trim()}`;
    }
    const res = await fetch(env.SMTP_RELAY_URL.trim(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        listUnsubscribe: params.unsubUrl,
      }),
    });
    return { ok: res.ok, provider: 'smtp_relay', error: res.ok ? undefined : `HTTP ${res.status}` };
  }

  return { ok: false, provider: 'dry_run', error: 'No outbound mail provider secret configured yet.' };
}

async function runDigestBatch(
  env: DigestWorkerEnv,
  options: { cadence: DigestFrequency | 'all'; dryRun?: boolean; limit?: number },
): Promise<{
  runId: string;
  provider: string;
  eligibleCount: number;
  sentCount: number;
  failedCount: number;
  notes: string;
}> {
  const now = new Date();
  const nowMs = now.getTime();
  const runId = `dig_${now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}_${crypto.randomUUID().slice(0, 6)}`;
  const siteUrl = (env.APP_URL || 'https://bananagallery.art').replace(/\/+$/, '');
  const provider = options.dryRun ? 'dry_run' : detectMailProvider(env);

  // Fetch live curated category links from Cloudflare Pages CDN
  const catRes = await fetch(`${siteUrl}/data/seo-category-links.json`);
  if (!catRes.ok) {
    throw new Error(`Failed to fetch seo-category-links.json: HTTP ${catRes.status}`);
  }
  const catalog = (await catRes.json()) as DigestCatalogIndex;

  // Query confirmed subscribers from D1
  const subRows = await env.DB.prepare(
    `SELECT id, email, lang, status, topics_json, frequency, pref_token, unsub_token, last_sent_at, digest_count
     FROM subscribers
     WHERE status = 'confirmed'
     ORDER BY created_at ASC
     LIMIT ?`,
  )
    .bind(Math.min(500, Math.max(1, options.limit || 200)))
    .all<SubscriberRow>();

  const rows = subRows.results || [];
  const eligible = rows.filter((row) =>
    isSubscriberDueForDigest(
      {
        status: row.status,
        frequency: normalizeSubscriptionFrequency(row.frequency),
        lastSentAt: row.last_sent_at,
      },
      nowMs,
      { forceCadence: options.cadence },
    ),
  );

  const dayOfYear = Math.floor(
    (nowMs - Date.UTC(now.getUTCFullYear(), 0, 0)) / (24 * 3600 * 1000),
  );
  const dateLabel = now.toISOString().slice(0, 10);

  let sentCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (const sub of eligible) {
    let parsedTopics: unknown = ['all'];
    try {
      parsedTopics = sub.topics_json ? JSON.parse(sub.topics_json) : ['all'];
    } catch {
      parsedTopics = ['all'];
    }
    const topics = normalizeSubscriptionTopics(parsedTopics);
    const freq = normalizeSubscriptionFrequency(sub.frequency);
    const lang: 'zh' | 'en' = sub.lang === 'en' ? 'en' : 'zh';
    const prompts = selectDigestPromptsForTopics(
      catalog,
      topics,
      freq === 'daily' ? 5 : 8,
      dayOfYear + (sub.digest_count || 0),
    );
    if (prompts.length === 0) continue;

    const manageToken = sub.pref_token || sub.unsub_token;
    const manageUrl = `${siteUrl}/api/preferences?t=${encodeURIComponent(manageToken)}`;
    const unsubUrl = `${siteUrl}/api/unsubscribe?t=${encodeURIComponent(sub.unsub_token)}`;

    const emailContent = buildDigestEmailContent({
      brandName: 'BananaGallery.art',
      siteUrl,
      lang,
      frequency: freq,
      topics,
      prompts,
      manageUrl,
      unsubUrl,
      dateLabel,
    });

    if (provider === 'dry_run') {
      continue;
    }

    const result = await sendDigestEmail(env, {
      to: sub.email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      unsubUrl,
    });

    if (result.ok) {
      sentCount += 1;
      await env.DB.prepare(
        'UPDATE subscribers SET last_sent_at = ?, digest_count = COALESCE(digest_count, 0) + 1, updated_at = ? WHERE id = ?',
      )
        .bind(now.toISOString(), now.toISOString(), sub.id)
        .run();
      await env.DB.prepare(
        'INSERT INTO email_events (subscriber_id, campaign_id, event_type, meta_json, created_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(sub.id, runId, 'sent', JSON.stringify({ frequency: freq, topics, provider: result.provider }), now.toISOString())
        .run();
    } else {
      failedCount += 1;
      if (result.error && errors.length < 5) {
        errors.push(`${sub.id}: ${result.error}`);
      }
    }
  }

  const finishedAt = new Date().toISOString();
  const notes =
    provider === 'dry_run'
      ? 'Dry run (configure RESEND_API_KEY, BREVO_API_KEY, or SMTP_RELAY_URL secret to deliver emails).'
      : errors.length > 0
        ? errors.join(' | ')
        : 'Batch completed cleanly.';

  await env.DB.prepare(
    `INSERT INTO digest_runs (id, cadence, provider, eligible_count, sent_count, failed_count, started_at, finished_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(runId, options.cadence, provider, eligible.length, sentCount, failedCount, now.toISOString(), finishedAt, notes)
    .run();

  return { runId, provider, eligibleCount: eligible.length, sentCount, failedCount, notes };
}

export default {
  async scheduled(_controller: { cron: string; scheduledTime: number }, env: DigestWorkerEnv): Promise<void> {
    await runDigestBatch(env, { cadence: 'all' });
  },

  async fetch(request: Request, env: DigestWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          worker: 'bananagallery-digest-worker',
          provider: detectMailProvider(env),
          cron: '0 1 * * * (09:00 UTC+8 daily; Mondays weekly)',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
      );
    }

    if (request.method === 'POST' && url.pathname === '/run') {
      const secret = env.DIGEST_CRON_SECRET?.trim();
      const auth = request.headers.get('authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!secret || !token || !constantTimeEqual(token, secret)) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = (await request.json().catch(() => ({}))) as {
        cadence?: string;
        dryRun?: boolean;
        limit?: number;
      };
      const cadence: DigestFrequency | 'all' =
        body.cadence === 'daily' || body.cadence === 'weekly' ? body.cadence : 'all';
      const summary = await runDigestBatch(env, {
        cadence,
        dryRun: Boolean(body.dryRun),
        limit: typeof body.limit === 'number' ? body.limit : 200,
      });
      return new Response(JSON.stringify({ ok: true, ...summary }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    return new Response('Not Found', { status: 404 });
  },
};
