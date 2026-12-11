import {
  extractBearerOrCookieToken,
  getOrCreateUser,
  jsonResponse,
  saveUserBookmarks,
  verifyToken,
  type GrowthContext,
} from './_growthShared';

async function requireMember(context: GrowthContext) {
  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) return null;
  return getOrCreateUser(payload.email, context.env);
}

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const user = await requireMember(context);
  if (!user) return jsonResponse({ error: 'Authentication required.' }, 401);
  return jsonResponse({ ok: true, bookmarks: user.bookmarks });
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const user = await requireMember(context);
  if (!user) return jsonResponse({ error: 'Authentication required.' }, 401);

  let body: { bookmarks?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  if (!Array.isArray(body.bookmarks)) {
    return jsonResponse({ error: 'bookmarks must be an array of prompt IDs.' }, 400);
  }

  const saved = await saveUserBookmarks(user, body.bookmarks as string[], context.env);
  return jsonResponse({ ok: true, bookmarks: saved });
}
