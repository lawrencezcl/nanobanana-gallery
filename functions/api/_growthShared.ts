/**
 * Shared Cloudflare Pages Functions utilities for Growth, Newsletter DOI,
 * Passwordless Magic-Link Auth, Cloud Bookmarks, Batch Export & Stripe Billing.
 *
 * Leading underscore ensures Cloudflare Pages does not route this file as an endpoint.
 */

export interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare: (query: string) => D1PreparedStatement;
}

export interface GrowthEnv {
  DB?: D1Database;
  JWT_SECRET?: string;
  ADMIN_SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_PRO_MONTHLY?: string;
  STRIPE_PRICE_PRO_ANNUAL?: string;
  STRIPE_PRICE_STUDIO_MONTHLY?: string;
  STRIPE_PRICE_STUDIO_ANNUAL?: string;
  APP_URL?: string;
}

export interface GrowthContext {
  request: Request;
  env: GrowthEnv;
}

export type MemberPlan = 'free' | 'pro' | 'studio';
export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'unpaid'
  | 'expired';

export interface StoredUser {
  id: string;
  email: string;
  plan: MemberPlan;
  subscriptionStatus?: SubscriptionStatus;
  planExpiresAt: string | null;
  bookmarks: string[];
  createdAt: string;
}

export interface ServerEntitlements {
  effectivePlan: MemberPlan;
  status: SubscriptionStatus;
  maxBookmarks: number;
  canBatchExport: boolean;
  maxExportRows: number;
  monthlyApiQuota: number;
  teamSeats: number;
  canManageApiKeys: boolean;
}

export interface StoredSubscriber {
  id: string;
  email: string;
  lang: string;
  source: string;
  status: 'pending' | 'confirmed' | 'unsubscribed';
  confirmToken: string;
  unsubToken: string;
  createdAt: string;
}

export interface StoredTakedownTicket {
  id: string;
  caseId: string;
  reporterName: string;
  reporterEmail: string;
  sourceUrl: string;
  reason: string;
  status: 'received' | 'reviewing' | 'action_required' | 'removed' | 'rejected' | 'appealed';
  submittedAt: string;
  slaDeadlineAt: string;
}

export interface StoredApiKey {
  id: string;
  userId: string;
  label: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

// Isolate-local fallback store used when Cloudflare D1 (`env.DB`) is not yet attached
const memSubscribers = new Map<string, StoredSubscriber>();
const memUsers = new Map<string, StoredUser>();
const memRateLimits = new Map<string, { count: number; resetAt: number }>();
const memProcessedWebhookIds = new Set<string>();
const memTakedowns = new Map<string, StoredTakedownTicket>();
const memApiKeys = new Map<string, StoredApiKey>();

let fallbackKeyCache: string | null = null;
function getFallbackKey(): string {
  if (!fallbackKeyCache) {
    fallbackKeyCache = crypto.randomUUID() + crypto.randomUUID();
  }
  return fallbackKeyCache;
}

const DISPOSABLE_DOMAINS = new Set<string>([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'sharklasers.com',
  'trashmail.com',
  'dispostable.com',
  'fakeinbox.com',
  'getnada.com',
  'maildrop.cc',
  'throwawaymail.com',
]);

export function generateRequestId(): string {
  return `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isSafePublicHttpsUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

/**
 * Verifies same-origin for cookie-authenticated mutations (POST/PUT/PATCH/DELETE).
 * Requests presenting an explicit Authorization: Bearer header are exempt from cookie CSRF.
 */
export function verifyCsrfOrigin(request: Request): boolean {
  const auth = request.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) return true;
  const origin = request.headers.get('origin');
  const expectedHost = new URL(request.url).host.toLowerCase();
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return request.headers.get('x-requested-with') === 'XMLHttpRequest';
}

export function computeServerEntitlements(user: StoredUser): ServerEntitlements {
  const now = Date.now();
  const expiresMs = user.planExpiresAt ? Date.parse(user.planExpiresAt) : Number.NaN;
  const isExpired = Number.isFinite(expiresMs) && expiresMs <= now;
  let status: SubscriptionStatus = user.subscriptionStatus ?? (user.plan === 'free' ? 'free' : 'active');
  if (user.plan === 'free') status = 'free';
  else if (isExpired) status = 'expired';

  const paidActive =
    user.plan !== 'free' &&
    !isExpired &&
    (status === 'active' || status === 'trialing' || status === 'canceled');

  const effectivePlan: MemberPlan = paidActive ? user.plan : 'free';
  if (effectivePlan === 'studio') {
    return {
      effectivePlan: 'studio',
      status,
      maxBookmarks: 10000,
      canBatchExport: true,
      maxExportRows: 10000,
      monthlyApiQuota: 10000,
      teamSeats: 5,
      canManageApiKeys: true,
    };
  }
  if (effectivePlan === 'pro') {
    return {
      effectivePlan: 'pro',
      status,
      maxBookmarks: 5000,
      canBatchExport: true,
      maxExportRows: 1000,
      monthlyApiQuota: 1000,
      teamSeats: 1,
      canManageApiKeys: true,
    };
  }
  return {
    effectivePlan: 'free',
    status,
    maxBookmarks: 50,
    canBatchExport: false,
    maxExportRows: 0,
    monthlyApiQuota: 0,
    teamSeats: 1,
    canManageApiKeys: false,
  };
}

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    ...(extraHeaders || {}),
  });
  return new Response(JSON.stringify(body), { status, headers });
}

export function validateEmailAddress(raw: unknown): { valid: boolean; email: string; error?: string } {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { valid: false, email: '', error: 'Please enter a valid email address.' };
  }
  const domain = email.split('@')[1] || '';
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { valid: false, email, error: 'Disposable email domains are not accepted.' };
  }
  return { valid: true, email };
}

export function checkEdgeRateLimit(key: string, maxRequests = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = memRateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    memRateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export interface RequestBrand {
  brandName: string;
  domain: string;
  origin: string;
}

export function resolveRequestBrand(request: Request): RequestBrand {
  const u = new URL(request.url);
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'bananagallery.art') {
    return { brandName: 'BananaGallery.art', domain: 'bananagallery.art', origin: 'https://bananagallery.art' };
  }
  if (host === 'bananagallery.site') {
    return { brandName: 'BananaGallery.site', domain: 'bananagallery.site', origin: 'https://bananagallery.site' };
  }
  if (host === 'bananagallery.cn') {
    return { brandName: 'BananaGallery.cn', domain: 'bananagallery.cn', origin: 'https://bananagallery.cn' };
  }
  if (host === 'nanobananagallery.com') {
    return { brandName: 'NanoBananaGallery.com', domain: 'nanobananagallery.com', origin: 'https://nanobananagallery.com' };
  }
  const cleanOrigin = `${u.protocol}//${u.host}`.replace(/\/+$/, '');
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.pages.dev') || host.endsWith('.run.app')) {
    return { brandName: 'BananaGallery', domain: host || 'localhost', origin: cleanOrigin };
  }
  return { brandName: host, domain: host, origin: `https://${host}` };
}

export function getOriginUrl(request: Request, env: GrowthEnv): string {
  const u = new URL(request.url);
  const host = u.hostname.toLowerCase();
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `${u.protocol}//${u.host}`.replace(/\/+$/, '');
  }
  if (env.APP_URL && /^https?:\/\//.test(env.APP_URL)) {
    return env.APP_URL.replace(/\/+$/, '');
  }
  return `${u.protocol}//${u.host}`.replace(/\/+$/, '');
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSigningSecret(env: GrowthEnv): string {
  return (
    (env.JWT_SECRET && env.JWT_SECRET.trim()) ||
    (env.ADMIN_SESSION_SECRET && env.ADMIN_SESSION_SECRET.trim()) ||
    getFallbackKey()
  );
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signToken(
  payload: Record<string, unknown>,
  env: GrowthEnv,
  ttlMs: number,
): Promise<string> {
  const enc = new TextEncoder();
  const fullPayload = { ...payload, exp: Date.now() + ttlMs };
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(fullPayload)));
  const sig = await hmacSign(payloadB64, getSigningSecret(env));
  return `${payloadB64}.${sig}`;
}

export async function verifyToken<T extends Record<string, unknown>>(
  token: string | null | undefined,
  env: GrowthEnv,
): Promise<T | null> {
  if (!token) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = await hmacSign(payloadB64, getSigningSecret(env));
  if (!constantTimeEqual(sigB64, expected)) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as T & {
      exp?: number;
    };
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerOrCookieToken(request: Request): string | null {
  const auth = request.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookie = request.headers.get('cookie') || '';
  const match = cookie.match(/(?:^|;\s*)bg_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function buildSessionCookieHeader(token: string, request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const base = `bg_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${30 * 24 * 3600}`;
  return isHttps ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const base = 'bg_session=; Path=/; HttpOnly; Max-Age=0';
  return isHttps ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`;
}

export async function getOrCreateUser(email: string, env: GrowthEnv): Promise<StoredUser> {
  const normalized = email.trim().toLowerCase();
  if (env.DB) {
    try {
      const existing = await env.DB.prepare(
        'SELECT id, email, plan, plan_expires_at, created_at FROM users WHERE email = ?',
      )
        .bind(normalized)
        .first<{
          id: string;
          email: string;
          plan: MemberPlan;
          plan_expires_at: string | null;
          created_at: string;
        }>();
      if (existing) {
        const bmRes = await env.DB.prepare('SELECT prompt_id FROM bookmarks WHERE user_id = ?')
          .bind(existing.id)
          .all<{ prompt_id: string }>();
        return {
          id: existing.id,
          email: existing.email,
          plan: existing.plan || 'free',
          planExpiresAt: existing.plan_expires_at,
          bookmarks: (bmRes.results || []).map((r) => r.prompt_id),
          createdAt: existing.created_at,
        };
      }
      const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
      const createdAt = new Date().toISOString();
      await env.DB.prepare(
        'INSERT INTO users (id, email, plan, created_at) VALUES (?, ?, ?, ?)',
      )
        .bind(id, normalized, 'free', createdAt)
        .run();
      return { id, email: normalized, plan: 'free', planExpiresAt: null, bookmarks: [], createdAt };
    } catch {
      // Fall back to isolate memory store if tables are not migrated yet
    }
  }

  const mem = memUsers.get(normalized);
  if (mem) return mem;
  const created: StoredUser = {
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    email: normalized,
    plan: 'free',
    planExpiresAt: null,
    bookmarks: [],
    createdAt: new Date().toISOString(),
  };
  memUsers.set(normalized, created);
  return created;
}

export async function saveUserBookmarks(
  user: StoredUser,
  bookmarks: string[],
  env: GrowthEnv,
): Promise<string[]> {
  const entitlements = computeServerEntitlements(user);
  const clean = Array.from(
    new Set(
      bookmarks
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 80)),
    ),
  ).slice(0, entitlements.maxBookmarks);

  if (env.DB) {
    try {
      await env.DB.prepare('DELETE FROM bookmarks WHERE user_id = ?').bind(user.id).run();
      for (const promptId of clean) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO bookmarks (user_id, prompt_id) VALUES (?, ?)',
        )
          .bind(user.id, promptId)
          .run();
      }
    } catch {
      // Fall back silently
    }
  }

  user.bookmarks = clean;
  memUsers.set(user.email, user);
  return clean;
}

export async function updateUserPlan(
  email: string,
  plan: MemberPlan,
  expiresAt: string | null,
  env: GrowthEnv,
  subscriptionStatus?: SubscriptionStatus,
): Promise<StoredUser> {
  const user = await getOrCreateUser(email, env);
  user.plan = plan;
  user.planExpiresAt = expiresAt;
  user.subscriptionStatus = subscriptionStatus ?? (plan === 'free' ? 'free' : 'active');
  if (env.DB) {
    try {
      await env.DB.prepare('UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?')
        .bind(plan, expiresAt, user.id)
        .run();
    } catch {
      // Fall back silently
    }
  }
  memUsers.set(user.email, user);
  return user;
}

export async function checkAndRecordWebhookEvent(
  eventId: string,
  eventType: string,
  env: GrowthEnv,
): Promise<{ alreadyProcessed: boolean }> {
  if (!eventId) return { alreadyProcessed: false };
  if (memProcessedWebhookIds.has(eventId)) return { alreadyProcessed: true };

  if (env.DB) {
    try {
      const existing = await env.DB.prepare('SELECT id FROM billing_events WHERE id = ?')
        .bind(eventId)
        .first<{ id: string }>();
      if (existing) {
        memProcessedWebhookIds.add(eventId);
        return { alreadyProcessed: true };
      }
      await env.DB.prepare(
        'INSERT INTO billing_events (id, event_type, processed_at) VALUES (?, ?, ?)',
      )
        .bind(eventId, eventType, new Date().toISOString())
        .run();
    } catch {
      // Fall back to isolate-local dedup set if billing_events table is not migrated yet
    }
  }

  memProcessedWebhookIds.add(eventId);
  return { alreadyProcessed: false };
}

export async function createTakedownTicket(
  ticket: StoredTakedownTicket,
  env: GrowthEnv,
): Promise<StoredTakedownTicket> {
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO takedown_tickets (id, case_id, reporter_name, reporter_email, source_url, reason, status, submitted_at, sla_deadline_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          ticket.id,
          ticket.caseId,
          ticket.reporterName,
          ticket.reporterEmail,
          ticket.sourceUrl,
          ticket.reason,
          ticket.status,
          ticket.submittedAt,
          ticket.slaDeadlineAt,
        )
        .run();
    } catch {
      // Fall back to isolate-local memory if table is not migrated yet
    }
  }
  memTakedowns.set(ticket.id, ticket);
  return ticket;
}

export async function createApiKeyForUser(
  userId: string,
  label: string,
  env: GrowthEnv,
): Promise<{ rawKey: string; record: Omit<StoredApiKey, 'keyHash'> }> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const randomHex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const rawKey = `bg_live_${randomHex}`;
  const keyHash = await sha256Hex(rawKey);
  const record: StoredApiKey = {
    id: `key_${crypto.randomUUID().slice(0, 12)}`,
    userId,
    label: label.trim().slice(0, 60) || 'Default Key',
    prefix: rawKey.slice(0, 14),
    keyHash,
    scopes: ['prompts:read'],
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };

  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO api_keys (id, user_id, label, prefix, key_hash, scopes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          record.id,
          record.userId,
          record.label,
          record.prefix,
          record.keyHash,
          JSON.stringify(record.scopes),
          record.createdAt,
        )
        .run();
    } catch {
      // Fall back to isolate-local memory
    }
  }
  memApiKeys.set(record.id, record);

  const { keyHash: _omit, ...publicRecord } = record;
  return { rawKey, record: publicRecord };
}

export async function listApiKeysForUser(
  userId: string,
  env: GrowthEnv,
): Promise<Array<Omit<StoredApiKey, 'keyHash'>>> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        'SELECT id, user_id, label, prefix, scopes, created_at, last_used_at, revoked_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
      )
        .bind(userId)
        .all<{
          id: string;
          user_id: string;
          label: string;
          prefix: string;
          scopes: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        }>();
      if (res.results) {
        return res.results.map((r) => ({
          id: r.id,
          userId: r.user_id,
          label: r.label,
          prefix: r.prefix,
          scopes: (() => {
            try {
              const p = JSON.parse(r.scopes);
              return Array.isArray(p) ? p : ['prompts:read'];
            } catch {
              return ['prompts:read'];
            }
          })(),
          createdAt: r.created_at,
          lastUsedAt: r.last_used_at,
          revokedAt: r.revoked_at,
        }));
      }
    } catch {
      // Fall back to isolate-local memory
    }
  }

  return Array.from(memApiKeys.values())
    .filter((k) => k.userId === userId)
    .map(({ keyHash: _omit, ...rest }) => rest);
}

export async function revokeApiKeyForUser(
  userId: string,
  keyId: string,
  env: GrowthEnv,
): Promise<boolean> {
  const revokedAt = new Date().toISOString();
  let revoked = false;
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        'UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ?',
      )
        .bind(revokedAt, keyId, userId)
        .run();
      if (res.success) revoked = true;
    } catch {
      // Fall back to memory
    }
  }
  const mem = memApiKeys.get(keyId);
  if (mem && mem.userId === userId) {
    mem.revokedAt = revokedAt;
    revoked = true;
  }
  return revoked;
}

export async function upsertSubscriber(
  sub: StoredSubscriber,
  env: GrowthEnv,
): Promise<{ alreadyConfirmed: boolean; record: StoredSubscriber }> {
  if (env.DB) {
    try {
      const existing = await env.DB.prepare(
        'SELECT id, email, lang, source, status, confirm_token, unsub_token, created_at FROM subscribers WHERE email = ?',
      )
        .bind(sub.email)
        .first<{
          id: string;
          email: string;
          lang: string;
          source: string;
          status: 'pending' | 'confirmed' | 'unsubscribed';
          confirm_token: string;
          unsub_token: string;
          created_at: string;
        }>();
      if (existing && existing.status === 'confirmed') {
        return {
          alreadyConfirmed: true,
          record: {
            id: existing.id,
            email: existing.email,
            lang: existing.lang,
            source: existing.source,
            status: existing.status,
            confirmToken: existing.confirm_token,
            unsubToken: existing.unsub_token,
            createdAt: existing.created_at,
          },
        };
      }
      await env.DB.prepare(
        `INSERT INTO subscribers (id, email, lang, source, status, confirm_token, unsub_token, created_at)
         VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET lang=excluded.lang, source=excluded.source, status='pending', confirm_token=excluded.confirm_token`,
      )
        .bind(sub.id, sub.email, sub.lang, sub.source, sub.confirmToken, sub.unsubToken, sub.createdAt)
        .run();
      return { alreadyConfirmed: false, record: sub };
    } catch {
      // Fall back to isolate memory store
    }
  }

  const existing = memSubscribers.get(sub.email);
  if (existing && existing.status === 'confirmed') {
    return { alreadyConfirmed: true, record: existing };
  }
  memSubscribers.set(sub.email, sub);
  return { alreadyConfirmed: false, record: sub };
}

export async function markSubscriberConfirmed(email: string, env: GrowthEnv): Promise<void> {
  if (env.DB) {
    try {
      await env.DB.prepare(
        "UPDATE subscribers SET status = 'confirmed', confirmed_at = ? WHERE email = ?",
      )
        .bind(new Date().toISOString(), email)
        .run();
    } catch {
      // ignore
    }
  }
  const existing = memSubscribers.get(email);
  if (existing) {
    existing.status = 'confirmed';
    memSubscribers.set(email, existing);
  }
}

export async function markSubscriberUnsubscribed(email: string, env: GrowthEnv): Promise<void> {
  if (env.DB) {
    try {
      await env.DB.prepare("UPDATE subscribers SET status = 'unsubscribed' WHERE email = ?")
        .bind(email)
        .run();
    } catch {
      // ignore
    }
  }
  const existing = memSubscribers.get(email);
  if (existing) {
    existing.status = 'unsubscribed';
    memSubscribers.set(email, existing);
  }
}

export async function sendEmailViaResend(
  env: GrowthEnv,
  params: { to: string; subject: string; html: string; unsubUrl?: string },
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  try {
    const headers: Record<string, string> = {};
    if (params.unsubUrl) {
      headers['List-Unsubscribe'] = `<${params.unsubUrl}>`;
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || 'BananaGallery.art <digest@bananagallery.art>',
        to: [params.to],
        subject: params.subject,
        html: params.html,
        headers,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}
