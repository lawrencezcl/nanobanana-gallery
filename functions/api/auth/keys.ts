import {
  computeServerEntitlements,
  createApiKeyForUser,
  extractBearerOrCookieToken,
  generateRequestId,
  getOrCreateUser,
  jsonResponse,
  listApiKeysForUser,
  revokeApiKeyForUser,
  verifyCsrfOrigin,
  verifyToken,
  type GrowthContext,
} from '../_growthShared';

async function requireMember(context: GrowthContext) {
  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) return null;
  return getOrCreateUser(payload.email, context.env);
}

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  const user = await requireMember(context);
  if (!user) return jsonResponse({ error: 'Authentication required.', code: 'UNAUTHORIZED', requestId }, 401);

  const entitlements = computeServerEntitlements(user);
  const keys = await listApiKeysForUser(user.id, context.env);
  return jsonResponse({ ok: true, requestId, entitlements, keys });
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  if (!verifyCsrfOrigin(context.request)) {
    return jsonResponse({ error: 'Cross-site request blocked.', code: 'CSRF_ORIGIN_MISMATCH', requestId }, 403);
  }
  const user = await requireMember(context);
  if (!user) return jsonResponse({ error: 'Authentication required.', code: 'UNAUTHORIZED', requestId }, 401);

  const entitlements = computeServerEntitlements(user);
  if (!entitlements.canManageApiKeys) {
    return jsonResponse(
      { error: 'Pro or Studio plan required to create API keys.', code: 'PAYMENT_REQUIRED', requestId },
      402,
    );
  }

  let body: { label?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    body = {};
  }

  const label = typeof body.label === 'string' ? body.label.trim().slice(0, 60) : 'Production Key';
  const created = await createApiKeyForUser(user.id, label, context.env);

  return jsonResponse(
    {
      ok: true,
      requestId,
      warning: 'Store this key securely now — it is hashed on the server and will not be displayed again.',
      apiKey: created.rawKey,
      record: created.record,
    },
    201,
  );
}

export async function onRequestDelete(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  if (!verifyCsrfOrigin(context.request)) {
    return jsonResponse({ error: 'Cross-site request blocked.', code: 'CSRF_ORIGIN_MISMATCH', requestId }, 403);
  }
  const user = await requireMember(context);
  if (!user) return jsonResponse({ error: 'Authentication required.', code: 'UNAUTHORIZED', requestId }, 401);

  const url = new URL(context.request.url);
  const keyId = (url.searchParams.get('id') || '').trim();
  if (!keyId) {
    return jsonResponse({ error: 'Missing key id.', code: 'INVALID_INPUT', requestId }, 400);
  }

  const revoked = await revokeApiKeyForUser(user.id, keyId, context.env);
  if (!revoked) {
    return jsonResponse({ error: 'API key not found.', code: 'NOT_FOUND', requestId }, 404);
  }
  return jsonResponse({ ok: true, requestId, revokedId: keyId });
}
