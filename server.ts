import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  escapeEmailHtml,
  formatTopicLabels,
  normalizeSubscriptionFrequency,
  normalizeSubscriptionTopics,
  SUBSCRIPTION_TOPICS,
  type DigestFrequency,
} from './src/lib/subscriptionLogic';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Session signing secret: read from server env, or fall back to an in-memory CSPRNG key
const SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim()) ||
  crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

interface ClaimedAdmin {
  username: string;
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

// In-memory one-time first-run claim store (used only when ADMIN_PASSWORD env is unset)
let claimedAdmin: ClaimedAdmin | null = null;
const revokedJtis = new Set<string>();

// Simple per-IP rate limiter for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 10;

function getEnvCredentials(): { username: string; password: string } | null {
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  const username = process.env.ADMIN_USERNAME?.trim() || 'admin';
  return { username, password };
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer of equal length to avoid timing leak
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasswordScrypt(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function verifyPasswordScrypt(password: string, saltHex: string, expectedHashHex: string): boolean {
  const { hashHex } = hashPasswordScrypt(password, saltHex);
  const a = Buffer.from(hashHex, 'hex');
  const b = Buffer.from(expectedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(username: string): { token: string; expiresAt: string } {
  const jti = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + TOKEN_TTL_MS;
  const payloadObj = { sub: username, role: 'admin', jti, exp };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifySessionToken(authHeader: string | undefined): { username: string; jti: string; expiresAt: string } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!constantTimeStringEqual(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      jti?: string;
      exp?: number;
    };
    if (!parsed.sub || parsed.role !== 'admin' || !parsed.jti || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (revokedJtis.has(parsed.jti)) return null;
    return {
      username: parsed.sub,
      jti: parsed.jti,
      expiresAt: new Date(parsed.exp).toISOString(),
    };
  } catch {
    return null;
  }
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Enforce no-store & noindex headers on all admin API routes
  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get('/api/admin/status', (req, res) => {
    const envCreds = getEnvCredentials();
    const mode = envCreds ? 'env' : claimedAdmin ? 'claimed' : 'setup_required';
    const session = verifySessionToken(req.headers.authorization);
    res.json({
      mode,
      authenticated: Boolean(session),
      username: session?.username ?? null,
      expiresAt: session?.expiresAt ?? null,
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (getEnvCredentials() || claimedAdmin) {
      res.status(409).json({
        error: 'Admin credentials are already configured.',
      });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || username.length > 64 || !/^[a-zA-Z0-9_@.-]+$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 3–64 characters (letters, numbers, _, ., -, @).',
      });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'Password must be at least 8 characters long.',
      });
      return;
    }

    const { saltHex, hashHex } = hashPasswordScrypt(password);
    claimedAdmin = {
      username,
      saltHex,
      hashHex,
      claimedAt: new Date().toISOString(),
    };

    const { token, expiresAt } = signSessionToken(username);
    res.status(201).json({
      token,
      username,
      expiresAt,
      mode: 'claimed',
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envCreds = getEnvCredentials();
    if (envCreds) {
      const userOk = constantTimeStringEqual(username, envCreds.username);
      const passOk = constantTimeStringEqual(password, envCreds.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const { token, expiresAt } = signSessionToken(envCreds.username);
      res.json({ token, username: envCreds.username, expiresAt, mode: 'env' });
      return;
    }

    if (!claimedAdmin) {
      res.status(409).json({
        error: 'Admin account not initialized yet. Complete first-run setup first.',
      });
      return;
    }

    const userOk = constantTimeStringEqual(username, claimedAdmin.username);
    const passOk = verifyPasswordScrypt(password, claimedAdmin.saltHex, claimedAdmin.hashHex);
    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const { token, expiresAt } = signSessionToken(claimedAdmin.username);
    res.json({ token, username: claimedAdmin.username, expiresAt, mode: 'claimed' });
  });

  app.get('/api/admin/session', (req, res) => {
    const session = verifySessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: session.username,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    const session = verifySessionToken(req.headers.authorization);
    if (session) {
      revokedJtis.add(session.jti);
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // Growth, Newsletter DOI, Magic-Link Auth, Bookmarks, Export & Telemetry API
  // =========================================================================
  const GROWTH_SECRET =
    (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) || SESSION_SECRET;
  const DISPOSABLE = new Set([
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
  ]);

  interface LocalMember {
    id: string;
    email: string;
    plan: 'free' | 'pro' | 'studio';
    planExpiresAt: string | null;
    promptPackPurchasedAt: string | null;
    bookmarks: string[];
    createdAt: string;
  }
  const subscribersStore = new Map<
    string,
    {
      email: string;
      status: 'pending' | 'confirmed' | 'unsubscribed';
      lang: 'zh' | 'en';
      source: string;
      topics: string[];
      frequency: DigestFrequency;
    }
  >();
  const membersStore = new Map<string, LocalMember>();

  const signGrowthToken = (payload: Record<string, unknown>, ttlMs: number): string => {
    const payloadB64 = Buffer.from(
      JSON.stringify({ ...payload, exp: Date.now() + ttlMs }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', GROWTH_SECRET)
      .update(payloadB64)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  };

  const verifyGrowthToken = <T extends Record<string, unknown>>(token: string | undefined): T | null => {
    if (!token) return null;
    const parts = token.trim().split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expected = crypto
      .createHmac('sha256', GROWTH_SECRET)
      .update(payloadB64)
      .digest('base64url');
    if (!constantTimeStringEqual(sigB64, expected)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as T & {
        exp?: number;
      };
      if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const extractMemberToken = (req: express.Request): string | undefined => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookie = req.headers.cookie || '';
    const m = cookie.match(/(?:^|;\s*)bg_session=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : undefined;
  };

  const getOrCreateMember = (email: string): LocalMember => {
    const clean = email.trim().toLowerCase();
    const existing = membersStore.get(clean);
    if (existing) return existing;
    const created: LocalMember = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      email: clean,
      plan: 'free',
      planExpiresAt: null,
      promptPackPurchasedAt: null,
      bookmarks: [],
      createdAt: new Date().toISOString(),
    };
    membersStore.set(clean, created);
    return created;
  };

  const validateGrowthEmail = (raw: unknown): { valid: boolean; email: string; error?: string } => {
    const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return { valid: false, email: '', error: 'Please enter a valid email address.' };
    }
    if (DISPOSABLE.has(email.split('@')[1] || '')) {
      return { valid: false, email, error: 'Disposable email domains are not accepted.' };
    }
    return { valid: true, email };
  };

  const escapeCsvCellLocal = (value: unknown): string => {
    let str = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };

  app.post('/api/t', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  app.post('/api/subscribe', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`sub:${ip}`)) {
      res.status(429).json({ error: 'Too many subscription attempts. Please try again later.' });
      return;
    }
    const check = validateGrowthEmail(req.body?.email);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    if (req.body?.consent !== true) {
      res.status(400).json({ error: 'Explicit consent is required.' });
      return;
    }
    const lang: 'zh' | 'en' = req.body?.lang === 'en' ? 'en' : 'zh';
    const source = typeof req.body?.source === 'string' ? req.body.source.slice(0, 40) : 'footer';
    const topics = normalizeSubscriptionTopics(req.body?.topics);
    const frequency = normalizeSubscriptionFrequency(req.body?.frequency);
    const origin = `${req.protocol}://${req.get('host')}`;
    const prefToken = signGrowthToken({ kind: 'doi_pref', email: check.email }, 365 * 24 * 3600 * 1000);
    const manageUrl = `${origin}/api/preferences?t=${encodeURIComponent(prefToken)}`;

    const existing = subscribersStore.get(check.email);
    if (existing?.status === 'confirmed') {
      existing.topics = topics;
      existing.frequency = frequency;
      existing.lang = lang;
      res.json({
        ok: true,
        status: 'already_confirmed',
        topics,
        frequency,
        manageUrl,
        delivered: false,
        message: 'Preferences updated for your confirmed subscription.',
      });
      return;
    }
    subscribersStore.set(check.email, {
      email: check.email,
      status: 'pending',
      lang,
      source,
      topics,
      frequency,
    });
    const confirmToken = signGrowthToken({ kind: 'doi_confirm', email: check.email }, 7 * 24 * 3600 * 1000);
    res.json({
      ok: true,
      status: 'pending_confirmation',
      topics,
      frequency,
      manageUrl,
      delivered: false,
      message: 'Confirmation email queued.',
      confirmPreviewUrl: `${origin}/api/confirm?t=${encodeURIComponent(confirmToken)}`,
    });
  });

  app.get('/api/confirm', (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : undefined;
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(token);
    if (!payload || payload.kind !== 'doi_confirm' || !payload.email) {
      res.status(400).type('html').send('<h1>确认链接无效或已过期</h1><p><a href="/">返回 BananaGallery.art</a></p>');
      return;
    }
    const sub = subscribersStore.get(payload.email);
    if (sub) sub.status = 'confirmed';
    const prefToken = signGrowthToken({ kind: 'doi_pref', email: payload.email }, 365 * 24 * 3600 * 1000);
    const topicsLabel = formatTopicLabels(sub?.topics || ['all'], sub?.lang || 'zh').join(' · ');
    const freqLabel = sub?.frequency === 'daily' ? '每日灵感 (Daily)' : '每周精选 (Weekly)';
    res
      .status(200)
      .type('html')
      .send(
        `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>订阅已确认</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;"><h1>订阅已确认 · Subscription Confirmed</h1><p>邮箱：<strong>${escapeEmailHtml(payload.email)}</strong></p><p>推送频率：<strong>${escapeEmailHtml(freqLabel)}</strong><br/>订阅主题：<strong>${escapeEmailHtml(topicsLabel)}</strong></p><p><a href="/api/preferences?t=${encodeURIComponent(prefToken)}">修改订阅主题与频率</a> &middot; <a href="/">返回首页</a></p></body></html>`,
      );
  });

  const renderLocalPreferencesHtml = (params: {
    email: string;
    token: string;
    topics: string[];
    frequency: DigestFrequency;
    lang: 'zh' | 'en';
    status: string;
    savedBanner?: string;
  }) => {
    const isZh = params.lang === 'zh';
    const selected = new Set(params.topics);
    const boxes = SUBSCRIPTION_TOPICS.map(
      (t) =>
        `<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid #e4e4e7;border-radius:10px;font-size:13px;"><input type="checkbox" name="topics" value="${escapeEmailHtml(t.slug)}" ${selected.has(t.slug) ? 'checked' : ''} /><span>${escapeEmailHtml(isZh ? t.nameZh : t.nameEn)}</span></label>`,
    ).join('');
    return `<!doctype html><html lang="${isZh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Manage Subscription Preferences</title></head><body style="font-family:system-ui,sans-serif;max-width:620px;margin:40px auto;padding:0 16px;"><h1>${isZh ? '管理您的提示词灵感订阅' : 'Manage Your Prompt Digest Preferences'}</h1><p>${escapeEmailHtml(params.email)} (${escapeEmailHtml(params.status)})</p>${params.savedBanner ? `<div style="padding:10px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;margin-bottom:14px;">${escapeEmailHtml(params.savedBanner)}</div>` : ''}<form method="POST" action="/api/preferences"><input type="hidden" name="t" value="${escapeEmailHtml(params.token)}" /><p><label><input type="radio" name="frequency" value="weekly" ${params.frequency === 'weekly' ? 'checked' : ''} /> Weekly</label> <label><input type="radio" name="frequency" value="daily" ${params.frequency === 'daily' ? 'checked' : ''} /> Daily</label></p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin-bottom:16px;">${boxes}</div><button type="submit" name="action" value="save" style="padding:10px 18px;background:#F5C400;border:none;border-radius:8px;font-weight:700;cursor:pointer;">${isZh ? '保存订阅设置' : 'Save Preferences'}</button> <a href="/" style="margin-left:12px;">${isZh ? '返回首页' : 'Back Home'}</a></form></body></html>`;
  };

  app.get('/api/preferences', (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : undefined;
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(token);
    if (!payload || !payload.email || (payload.kind !== 'doi_pref' && payload.kind !== 'doi_unsub')) {
      res.status(400).type('html').send('<h1>订阅管理链接无效或已过期</h1>');
      return;
    }
    const sub = subscribersStore.get(payload.email);
    const topics = sub?.topics || ['all'];
    const frequency = sub?.frequency || 'weekly';
    const lang: 'zh' | 'en' = sub?.lang === 'en' ? 'en' : 'zh';
    const status = sub?.status || 'confirmed';
    if (req.query.format === 'json') {
      res.json({ ok: true, email: payload.email, topics, frequency, lang, status });
      return;
    }
    res.status(200).type('html').send(
      renderLocalPreferencesHtml({ email: payload.email, token: token || '', topics, frequency, lang, status }),
    );
  });

  app.post('/api/preferences', express.urlencoded({ extended: true }), (req, res) => {
    const token = typeof req.body?.t === 'string' ? req.body.t : undefined;
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(token);
    if (!payload || !payload.email || (payload.kind !== 'doi_pref' && payload.kind !== 'doi_unsub')) {
      res.status(400).json({ error: 'Invalid or expired preferences token.' });
      return;
    }
    const rawTopics = Array.isArray(req.body?.topics)
      ? req.body.topics
      : typeof req.body?.topics === 'string'
        ? [req.body.topics]
        : ['all'];
    const topics = normalizeSubscriptionTopics(rawTopics);
    const frequency = normalizeSubscriptionFrequency(req.body?.frequency);
    const lang: 'zh' | 'en' = req.body?.lang === 'en' ? 'en' : 'zh';
    const action = req.body?.action || 'save';
    const existing = subscribersStore.get(payload.email);
    const nextStatus = action === 'unsubscribe' ? 'unsubscribed' : 'confirmed';
    subscribersStore.set(payload.email, {
      email: payload.email,
      status: nextStatus,
      lang,
      source: existing?.source || 'preferences',
      topics,
      frequency,
    });
    if (req.is('application/json')) {
      res.json({ ok: true, email: payload.email, topics, frequency, lang, status: nextStatus });
      return;
    }
    res.status(200).type('html').send(
      renderLocalPreferencesHtml({
        email: payload.email,
        token: token || '',
        topics,
        frequency,
        lang,
        status: nextStatus,
        savedBanner: action === 'unsubscribe' ? '已退订所有邮件。' : '订阅偏好已保存！',
      }),
    );
  });

  app.all('/api/unsubscribe', (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : undefined;
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(token);
    if (!payload || payload.kind !== 'doi_unsub' || !payload.email) {
      res.status(400).send('Invalid unsubscribe token.');
      return;
    }
    const sub = subscribersStore.get(payload.email);
    if (sub) sub.status = 'unsubscribed';
    if (req.method === 'POST') {
      res.status(204).end();
      return;
    }
    res.status(200).type('html').send('<h1>已退订周报 · Unsubscribed</h1><p><a href="/">返回首页</a></p>');
  });

  app.post('/api/auth/magic', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`magic:${ip}`)) {
      res.status(429).json({ error: 'Too many login requests. Please wait 15 minutes.' });
      return;
    }
    const check = validateGrowthEmail(req.body?.email);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    const magicToken = signGrowthToken(
      { kind: 'magic_login', email: check.email, nonce: crypto.randomBytes(8).toString('hex') },
      15 * 60 * 1000,
    );
    res.json({
      ok: true,
      message: 'Magic sign-in link sent.',
      verifyPreviewToken: magicToken,
    });
  });

  app.get('/api/auth/callback', (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : undefined;
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(token);
    if (!payload || payload.kind !== 'magic_login' || !payload.email) {
      res.status(401).json({ error: 'Invalid or expired magic login link.' });
      return;
    }
    const user = getOrCreateMember(payload.email);
    const sessionToken = signGrowthToken(
      { kind: 'member_session', sub: user.id, email: user.email },
      30 * 24 * 3600 * 1000,
    );
    res.setHeader('Set-Cookie', `bg_session=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}`);
    if (req.query.mode === 'json') {
      res.json({ ok: true, token: sessionToken, user });
      return;
    }
    res.redirect(302, '/account');
  });

  app.get('/api/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(extractMemberToken(req));
    if (!payload || payload.kind !== 'member_session' || !payload.email) {
      res.status(200).json({ authenticated: false, user: null });
      return;
    }
    const user = getOrCreateMember(payload.email);
    res.json({ authenticated: true, user });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader('Set-Cookie', 'bg_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/bookmarks', (req, res) => {
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(extractMemberToken(req));
    if (!payload || payload.kind !== 'member_session' || !payload.email) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = getOrCreateMember(payload.email);
    res.json({ ok: true, bookmarks: user.bookmarks });
  });

  app.post('/api/bookmarks', (req, res) => {
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(extractMemberToken(req));
    if (!payload || payload.kind !== 'member_session' || !payload.email) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!Array.isArray(req.body?.bookmarks)) {
      res.status(400).json({ error: 'bookmarks must be an array.' });
      return;
    }
    const user = getOrCreateMember(payload.email);
    user.bookmarks = Array.from(
      new Set(
        (req.body.bookmarks as unknown[])
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim().slice(0, 80)),
      ),
    ).slice(0, user.plan === 'free' ? 50 : 5000);
    res.json({ ok: true, bookmarks: user.bookmarks });
  });

  app.post('/api/billing/checkout', async (req, res) => {
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(extractMemberToken(req));
    if (!payload || payload.kind !== 'member_session' || !payload.email) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const plan =
      req.body?.plan === 'studio' ? 'studio' : req.body?.plan === 'prompt_pack' ? 'prompt_pack' : 'pro';
    const interval =
      plan === 'prompt_pack' ? 'one_time' : req.body?.interval === 'monthly' ? 'monthly' : 'yearly';
    const apiKey = process.env.CREEM_API_KEY?.trim();
    const productId =
      plan === 'prompt_pack'
        ? process.env.CREEM_PRODUCT_PROMPT_PACK
        : plan === 'studio'
          ? interval === 'monthly'
            ? process.env.CREEM_PRODUCT_STUDIO_MONTHLY
            : process.env.CREEM_PRODUCT_STUDIO_YEARLY
          : interval === 'monthly'
            ? process.env.CREEM_PRODUCT_PRO_MONTHLY
            : process.env.CREEM_PRODUCT_PRO_YEARLY;
    if (!apiKey || !productId) {
      res.status(503).json({ error: 'Billing is temporarily unavailable' });
      return;
    }
    const user = getOrCreateMember(payload.email);
    const apiBase = (process.env.CREEM_API_BASE_URL || 'https://api.creem.io').replace(/\/+$/, '');
    const origin = process.env.APP_URL?.replace(/\/+$/, '') || 'https://bananagallery.art';
    try {
      const creemRes = await fetch(`${apiBase}/v1/checkouts`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          product_id: productId,
          request_id: `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
          success_url: plan === 'prompt_pack' ? `${origin}/account?pack=1` : `${origin}/account?upgraded=1`,
          customer: { email: user.email },
          metadata: { user_id: user.id, email: user.email, plan, interval },
        }),
      });
      const creemData = (await creemRes.json().catch(() => ({}))) as { checkout_url?: string };
      if (!creemRes.ok || !creemData.checkout_url) {
        res.status(502).json({ error: 'Creem checkout creation failed.' });
        return;
      }
      res.json({ ok: true, checkoutUrl: creemData.checkout_url });
    } catch {
      res.status(502).json({ error: 'Creem checkout creation failed.' });
    }
  });

  app.post('/api/export', (req, res) => {
    const payload = verifyGrowthToken<{ kind?: string; email?: string }>(extractMemberToken(req));
    if (!payload || payload.kind !== 'member_session' || !payload.email) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const user = getOrCreateMember(payload.email);
    if (user.plan !== 'pro' && user.plan !== 'studio') {
      res.status(402).json({ error: 'Pro or Studio plan required for batch CSV/JSON export.' });
      return;
    }
    const format = req.body?.format === 'json' ? 'json' : 'csv';
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 1000) : [];
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bananagallery-prompts.json"');
      res.send(JSON.stringify({ exportedAt: new Date().toISOString(), count: items.length, items }, null, 2));
      return;
    }
    const header = ['id', 'title_zh', 'title_en', 'model', 'aspect_ratio', 'resolution', 'prompt_text', 'permalink', 'image_url'];
    const rows = items.map((it: Record<string, unknown>) => [
      it.id || '',
      it.titleZh || '',
      it.titleEn || '',
      it.model || '',
      it.aspectRatio || '',
      it.resolution || '',
      it.promptText || '',
      `https://bananagallery.art/prompt/${encodeURIComponent(String(it.id || ''))}`,
      it.imageUrl || '',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(escapeCsvCellLocal).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bananagallery-prompts.csv"');
    res.send(csv);
  });

  app.get('/og/p/:id', (req, res) => {
    const cleanId = String(req.params.id || 'prompt').replace(/\.svg$/i, '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
    const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#09090B"/><rect width="1200" height="8" fill="#F5C400"/><text x="72" y="96" fill="#FAFAFA" font-family="system-ui,sans-serif" font-size="36" font-weight="700">BananaGallery.art</text><text x="72" y="260" fill="#F5C400" font-family="monospace" font-size="28">${cleanId}</text><text x="72" y="340" fill="#D4D4D8" font-family="system-ui,sans-serif" font-size="26">50,224 Curated Nano Banana AI Image Prompts</text></svg>`;
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.send(svg);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BananaGallery.art server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
