import { jsonResponse, revokeJti, verifyEdgeToken, type AdminEnv } from './_auth';

export const onRequestPost = async (context: { request: Request; env: AdminEnv }) => {
  const session = await verifyEdgeToken(context.request.headers.get('Authorization'), context.env);
  if (session) {
    revokeJti(session.jti);
  }
  return jsonResponse({ ok: true });
};
