import { jsonResponse, verifyEdgeToken, type AdminEnv } from './_auth';

export const onRequestGet = async (context: { request: Request; env: AdminEnv }) => {
  const session = await verifyEdgeToken(context.request.headers.get('Authorization'), context.env);
  if (!session) {
    return jsonResponse({ authenticated: false }, 401);
  }
  return jsonResponse({
    authenticated: true,
    username: session.username,
    expiresAt: session.expiresAt,
  });
};
