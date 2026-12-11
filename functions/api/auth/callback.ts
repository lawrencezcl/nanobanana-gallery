import {
  buildSessionCookieHeader,
  getOrCreateUser,
  jsonResponse,
  signToken,
  verifyToken,
  type GrowthContext,
} from '../_growthShared';

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('t');
  const mode = url.searchParams.get('mode');

  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'magic_login' || !payload.email) {
    return jsonResponse({ error: 'Invalid or expired magic login link.' }, 401);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  const sessionToken = await signToken(
    { kind: 'member_session', sub: user.id, email: user.email },
    context.env,
    30 * 24 * 3600 * 1000,
  );

  const setCookie = buildSessionCookieHeader(sessionToken, context.request);

  if (mode === 'json') {
    return jsonResponse(
      { ok: true, token: sessionToken, user },
      200,
      { 'Set-Cookie': setCookie },
    );
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: '/account',
      'Set-Cookie': setCookie,
      'Cache-Control': 'no-store',
    },
  });
}
