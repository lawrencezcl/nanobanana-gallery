import { getClaimedAdmin, getEnvCreds, jsonResponse, verifyEdgeToken, type AdminEnv } from './_auth';

export const onRequestGet = async (context: { request: Request; env: AdminEnv }) => {
  const envCreds = getEnvCreds(context.env);
  const mode = envCreds ? 'env' : getClaimedAdmin() ? 'claimed' : 'setup_required';
  const session = await verifyEdgeToken(context.request.headers.get('Authorization'), context.env);
  return jsonResponse({
    mode,
    authenticated: Boolean(session),
    username: session?.username ?? null,
    expiresAt: session?.expiresAt ?? null,
  });
};
