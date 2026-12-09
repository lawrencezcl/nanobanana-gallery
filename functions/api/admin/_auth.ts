/**
 * Cloudflare Pages Functions — Server-side Admin Authentication Helpers
 * Uses Web Crypto PBKDF2-SHA256 + HMAC-SHA256 with constant-time comparisons.
 */

export interface AdminEnv {
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_SESSION_SECRET?: string;
}

interface ClaimedRecord {
  username: string;
  saltHex: string;
  hashHex: string;
}

// Lazily initialized inside request handlers (Cloudflare Workers disallows CSPRNG in global scope)
let fallbackSecretHex: string | null = null;

let claimedEdgeAdmin: ClaimedRecord | null = null;
const revokedEdgeJtis = new Set<string>();
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

const enc = new TextEncoder();

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function getEnvCreds(env: AdminEnv): { username: string; password: string } | null {
  const password = env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  const username = env.ADMIN_USERNAME?.trim() || 'admin';
  return { username, password };
}

export function getClaimedAdmin(): ClaimedRecord | null {
  return claimedEdgeAdmin;
}

export function setClaimedAdmin(record: ClaimedRecord): void {
  claimedEdgeAdmin = record;
}

export function revokeJti(jti: string): void {
  revokedEdgeJtis.add(jti);
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bytesA = enc.encode(a);
  const bytesB = enc.encode(b);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

function toHex(buf: Uint8Array): string {
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function hashPasswordPbkdf2(
  password: string,
  saltHex?: string,
): Promise<{ saltHex: string; hashHex: string }> {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return { saltHex: toHex(salt), hashHex: toHex(new Uint8Array(bits)) };
}

export async function verifyPasswordPbkdf2(
  password: string,
  saltHex: string,
  expectedHashHex: string,
): Promise<boolean> {
  const { hashHex } = await hashPasswordPbkdf2(password, saltHex);
  return constantTimeEqual(hashHex, expectedHashHex);
}

async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

function getSigningSecret(env: AdminEnv): string {
  if (env.ADMIN_SESSION_SECRET && env.ADMIN_SESSION_SECRET.trim()) {
    return env.ADMIN_SESSION_SECRET.trim();
  }
  if (!fallbackSecretHex) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    fallbackSecretHex = toHex(bytes);
  }
  return fallbackSecretHex;
}

export async function signEdgeToken(
  username: string,
  env: AdminEnv,
): Promise<{ token: string; expiresAt: string }> {
  const jti = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = toBase64Url(enc.encode(JSON.stringify({ sub: username, role: 'admin', jti, exp })));
  const sig = await hmacSign(payload, getSigningSecret(env));
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export async function verifyEdgeToken(
  authHeader: string | null,
  env: AdminEnv,
): Promise<{ username: string; jti: string; expiresAt: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const raw = authHeader.slice(7).trim();
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  const expectedSig = await hmacSign(payloadB64, getSigningSecret(env));
  if (!constantTimeEqual(sigB64, expectedSig)) return null;

  try {
    const jsonText = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(jsonText) as {
      sub?: string;
      role?: string;
      jti?: string;
      exp?: number;
    };
    if (!parsed.sub || parsed.role !== 'admin' || !parsed.jti || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (revokedEdgeJtis.has(parsed.jti)) return null;
    return {
      username: parsed.sub,
      jti: parsed.jti,
      expiresAt: new Date(parsed.exp).toISOString(),
    };
  } catch {
    return null;
  }
}
