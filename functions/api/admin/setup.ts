import {
  getClaimedAdmin,
  getEnvCreds,
  hashPasswordPbkdf2,
  jsonResponse,
  setClaimedAdmin,
  signEdgeToken,
  type AdminEnv,
} from './_auth';

export const onRequestPost = async (context: { request: Request; env: AdminEnv }) => {
  if (getEnvCreds(context.env) || getClaimedAdmin()) {
    return jsonResponse({ error: 'Admin credentials are already configured.' }, 409);
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = (await context.request.json()) as { username?: unknown; password?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (username.length < 3 || username.length > 64 || !/^[a-zA-Z0-9_@.-]+$/.test(username)) {
    return jsonResponse({ error: 'Username must be 3–64 valid characters.' }, 400);
  }
  if (password.length < 8 || password.length > 128) {
    return jsonResponse({ error: 'Password must be at least 8 characters long.' }, 400);
  }

  const { saltHex, hashHex } = await hashPasswordPbkdf2(password);
  setClaimedAdmin({ username, saltHex, hashHex });
  const { token, expiresAt } = await signEdgeToken(username, context.env);
  return jsonResponse({ token, username, expiresAt, mode: 'claimed' }, 201);
};
