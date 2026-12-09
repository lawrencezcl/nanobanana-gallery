import {
  constantTimeEqual,
  getClaimedAdmin,
  getEnvCreds,
  jsonResponse,
  signEdgeToken,
  verifyPasswordPbkdf2,
  type AdminEnv,
} from './_auth';

export const onRequestPost = async (context: { request: Request; env: AdminEnv }) => {
  let body: { username?: unknown; password?: unknown };
  try {
    body = (await context.request.json()) as { username?: unknown; password?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) {
    return jsonResponse({ error: 'Username and password are required.' }, 400);
  }

  const envCreds = getEnvCreds(context.env);
  if (envCreds) {
    const userOk = constantTimeEqual(username, envCreds.username);
    const passOk = constantTimeEqual(password, envCreds.password);
    if (!userOk || !passOk) {
      return jsonResponse({ error: 'Invalid admin credentials.' }, 401);
    }
    const { token, expiresAt } = await signEdgeToken(envCreds.username, context.env);
    return jsonResponse({ token, username: envCreds.username, expiresAt, mode: 'env' });
  }

  const claimed = getClaimedAdmin();
  if (!claimed) {
    return jsonResponse({ error: 'Admin account not initialized yet.' }, 409);
  }

  const userOk = constantTimeEqual(username, claimed.username);
  const passOk = await verifyPasswordPbkdf2(password, claimed.saltHex, claimed.hashHex);
  if (!userOk || !passOk) {
    return jsonResponse({ error: 'Invalid admin credentials.' }, 401);
  }

  const { token, expiresAt } = await signEdgeToken(claimed.username, context.env);
  return jsonResponse({ token, username: claimed.username, expiresAt, mode: 'claimed' });
};
