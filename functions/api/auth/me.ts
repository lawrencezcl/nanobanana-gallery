import {
  extractBearerOrCookieToken,
  getOrCreateUser,
  jsonResponse,
  verifyToken,
  type GrowthContext,
} from '../_growthShared';

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const rawToken = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(rawToken, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) {
    return jsonResponse({ authenticated: false, user: null }, 200);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  return jsonResponse({ authenticated: true, user });
}
