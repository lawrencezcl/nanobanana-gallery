export type AdminAuthMode = 'env' | 'claimed' | 'setup_required';

export interface AdminStatusResponse {
  mode: AdminAuthMode;
  authenticated: boolean;
  username: string | null;
  expiresAt: string | null;
}

export interface AdminSession {
  token: string;
  username: string;
  expiresAt: string;
  mode: AdminAuthMode;
}

export async function fetchAdminStatus(token?: string | null): Promise<AdminStatusResponse> {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch('/api/admin/status', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Unable to reach admin authentication service.');
  }
  return (await res.json()) as AdminStatusResponse;
}

export async function setupAdminAccount(
  username: string,
  password: string,
): Promise<AdminSession> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    cache: 'no-store',
  });
  const data = (await res.json()) as Partial<AdminSession> & { error?: string };
  if (!res.ok || !data.token || !data.username) {
    throw new Error(data.error || 'Admin setup failed.');
  }
  return {
    token: data.token,
    username: data.username,
    expiresAt: data.expiresAt || '',
    mode: data.mode || 'claimed',
  };
}

export async function loginAdmin(username: string, password: string): Promise<AdminSession> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    cache: 'no-store',
  });
  const data = (await res.json()) as Partial<AdminSession> & { error?: string };
  if (!res.ok || !data.token || !data.username) {
    throw new Error(data.error || 'Invalid username or password.');
  }
  return {
    token: data.token,
    username: data.username,
    expiresAt: data.expiresAt || '',
    mode: data.mode || 'env',
  };
}

export async function logoutAdmin(token: string): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  } catch {
    // Ignore network errors during logout
  }
}

/**
 * Validates external URLs supplied in admin forms to block javascript:/data:/http: schemes.
 */
export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
