import { verifyEdgeToken } from './_auth';
import {
  detectConfiguredMailProvider,
  getOriginUrl,
  jsonResponse,
  resolveRequestBrand,
  sendEmailViaResend,
  validateEmailAddress,
  type GrowthContext,
} from '../_growthShared';
import {
  buildDigestEmailContent,
  normalizeSubscriptionFrequency,
  normalizeSubscriptionTopics,
  selectDigestPromptsForTopics,
  type DigestCatalogIndex,
} from '../../../src/lib/subscriptionLogic';

async function fetchCatalogLinks(context: GrowthContext): Promise<DigestCatalogIndex | null> {
  try {
    if (context.env.ASSETS) {
      const assetUrl = new URL('/data/seo-category-links.json', context.request.url);
      const res = await context.env.ASSETS.fetch(new Request(assetUrl.toString()));
      if (res.ok) return (await res.json()) as DigestCatalogIndex;
    }
    const origin = getOriginUrl(context.request, context.env);
    const res = await fetch(`${origin}/data/seo-category-links.json`);
    if (res.ok) return (await res.json()) as DigestCatalogIndex;
  } catch {
    // ignore
  }
  return null;
}

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const admin = await verifyEdgeToken(context.request.headers.get('authorization'), context.env);
  if (!admin) {
    return jsonResponse({ error: 'Admin authentication required.' }, 401);
  }

  const provider = detectConfiguredMailProvider(context.env);
  let stats = {
    total: 0,
    confirmed: 0,
    pending: 0,
    unsubscribed: 0,
    dailyCount: 0,
    weeklyCount: 0,
    byTopic: {} as Record<string, number>,
  };
  let recentRuns: Array<Record<string, unknown>> = [];

  if (context.env.DB) {
    try {
      const rows = await context.env.DB.prepare(
        'SELECT status, frequency, topics_json FROM subscribers',
      ).all<{ status: string; frequency: string | null; topics_json: string | null }>();
      for (const r of rows.results || []) {
        stats.total += 1;
        if (r.status === 'confirmed') {
          stats.confirmed += 1;
          if (r.frequency === 'daily') stats.dailyCount += 1;
          else stats.weeklyCount += 1;
          let topics: string[] = ['all'];
          try {
            const parsed = r.topics_json ? JSON.parse(r.topics_json) : ['all'];
            if (Array.isArray(parsed) && parsed.length > 0) topics = parsed.map(String);
          } catch {
            topics = ['all'];
          }
          for (const slug of topics) {
            stats.byTopic[slug] = (stats.byTopic[slug] || 0) + 1;
          }
        } else if (r.status === 'pending') {
          stats.pending += 1;
        } else if (r.status === 'unsubscribed') {
          stats.unsubscribed += 1;
        }
      }

      const runsRes = await context.env.DB.prepare(
        'SELECT id, cadence, provider, eligible_count, sent_count, failed_count, started_at, finished_at, notes FROM digest_runs ORDER BY started_at DESC LIMIT 10',
      ).all<Record<string, unknown>>();
      recentRuns = runsRes.results || [];
    } catch {
      // ignore if tables empty
    }
  }

  return jsonResponse({
    ok: true,
    d1Connected: Boolean(context.env.DB),
    mailProvider: provider,
    senderFrom: context.env.RESEND_FROM || 'BananaGallery.art <digest@bananagallery.art>',
    cronSchedule: '0 1 * * * (09:00 UTC+8 daily; Mondays weekly)',
    stats,
    recentRuns,
  });
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const admin = await verifyEdgeToken(context.request.headers.get('authorization'), context.env);
  if (!admin) {
    return jsonResponse({ error: 'Admin authentication required.' }, 401);
  }

  const body = (await context.request.json().catch(() => ({}))) as {
    action?: string;
    toEmail?: string;
    topics?: unknown;
    frequency?: unknown;
    lang?: unknown;
  };

  const topics = normalizeSubscriptionTopics(body.topics);
  const frequency = normalizeSubscriptionFrequency(body.frequency);
  const lang: 'zh' | 'en' = body.lang === 'en' ? 'en' : 'zh';
  const catalog = await fetchCatalogLinks(context);
  const prompts = selectDigestPromptsForTopics(catalog, topics, frequency === 'daily' ? 5 : 8, 0);
  const origin = getOriginUrl(context.request, context.env);
  const brand = resolveRequestBrand(context.request);

  const rendered = buildDigestEmailContent({
    brandName: brand.brandName,
    siteUrl: origin,
    lang,
    frequency,
    topics,
    prompts,
    manageUrl: `${origin}/api/preferences?t=preview`,
    unsubUrl: `${origin}/api/unsubscribe?t=preview`,
  });

  if (body.action === 'test_send') {
    const check = validateEmailAddress(body.toEmail);
    if (!check.valid) {
      return jsonResponse({ error: check.error || 'Valid recipient email required.' }, 400);
    }
    const delivered = await sendEmailViaResend(context.env, {
      to: check.email,
      subject: `[TEST] ${rendered.subject}`,
      html: rendered.html,
      text: rendered.text,
      unsubUrl: `${origin}/api/unsubscribe?t=preview`,
    });
    return jsonResponse({
      ok: true,
      delivered,
      provider: detectConfiguredMailProvider(context.env),
      subject: rendered.subject,
      promptCount: prompts.length,
    });
  }

  return jsonResponse({
    ok: true,
    subject: rendered.subject,
    promptCount: prompts.length,
    html: rendered.html,
    text: rendered.text,
  });
}
