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

export interface StoredUser {
  id: string;
  email: string;
  plan: MemberPlan;
  planExpiresAt: string | null;
  bookmarks: string[];
  createdAt: string;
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

// Isolate-local fallback store used when Cloudflare D1 (`env.DB`) is not yet attached
const memSubscribers = new Map<string, StoredSubscriber>();
const memUsers = new Map<string, StoredUser>();
const memRateLimits = new Map<string, { count: number; resetAt: number }>();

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

export function getOriginUrl(request: Request, env: GrowthEnv): string {
  if (env.APP_URL && /^https?:\/\//.test(env.APP_URL)) {
    return env.APP_URL.replace(/\/+$/, '');
  }
  const u = new URL(request.url);
  return `${u.protocol}//${u.host}`;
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
  const clean = Array.from(
    new Set(
      bookmarks
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 80)),
    ),
  ).slice(0, user.plan === 'free' ? 50 : 5000);

  if (env.DB) {
    try {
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
): Promise<StoredUser> {
  const user = await getOrCreateUser(email, env);
  user.plan = plan;
  user.planExpiresAt = expiresAt;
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
