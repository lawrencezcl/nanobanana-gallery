import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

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
