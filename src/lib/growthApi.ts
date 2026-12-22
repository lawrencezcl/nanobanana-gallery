import type { Language, PromptCase } from '../types/case';
import type { BillingInterval, MemberPlan } from './growthLogic';
import type { DigestFrequency } from './subscriptionLogic';

export interface MemberUser {
  id: string;
  email: string;
  plan: MemberPlan;
  planExpiresAt: string | null;
  promptPackPurchasedAt?: string | null;
  bookmarks: string[];
  createdAt: string;
}

export interface MemberSession {
  token: string;
  user: MemberUser;
}

export interface SubscribeResponse {
  ok: boolean;
  status?: 'pending_confirmation' | 'already_confirmed';
  message?: string;
  topics?: string[];
  frequency?: DigestFrequency;
  confirmPreviewUrl?: string;
  manageUrl?: string;
  delivered?: boolean;
  error?: string;
}

export interface MagicLinkResponse {
  ok: boolean;
  message?: string;
  verifyPreviewToken?: string;
  error?: string;
}

export async function subscribeNewsletter(payload: {
  email: string;
  lang: Language;
  source: string;
  consent: boolean;
  topics?: string[];
  frequency?: DigestFrequency;
}): Promise<SubscribeResponse> {
  try {
    const res = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as SubscribeResponse;
    if (!res.ok) {
      return { ok: false, error: data.error || 'Subscription failed.' };
    }
    return { ...data, ok: true };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export async function requestMagicLink(payload: {
  email: string;
  lang: Language;
}): Promise<MagicLinkResponse> {
  try {
    const res = await fetch('/api/auth/magic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as MagicLinkResponse;
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not send login link.' };
    }
    return { ...data, ok: true };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export async function verifyMagicLinkToken(
  token: string,
): Promise<{ ok: boolean; session?: MemberSession; error?: string }> {
  try {
    const res = await fetch(
      `/api/auth/callback?t=${encodeURIComponent(token)}&mode=json`,
      { method: 'GET', credentials: 'include' },
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      user?: MemberUser;
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      return { ok: false, error: data.error || 'Invalid or expired login link.' };
    }
    return { ok: true, session: { token: data.token, user: data.user } };
  } catch {
    return { ok: false, error: 'Network error verifying login link.' };
  }
}

export async function fetchMemberMe(
  bearerToken?: string | null,
): Promise<MemberUser | null> {
  try {
    const headers: Record<string, string> = {};
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { user?: MemberUser } | null;
    return data?.user || null;
  } catch {
    return null;
  }
}

export async function logoutMember(bearerToken?: string | null): Promise<void> {
  try {
    const headers: Record<string, string> = {};
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // Ignore logout network error
  }
}

export async function syncMemberBookmarks(
  bookmarkIds: string[],
  bearerToken?: string | null,
): Promise<{ ok: boolean; bookmarks?: string[]; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch('/api/bookmarks', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ bookmarks: bookmarkIds }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      bookmarks?: string[];
      error?: string;
    };
    if (!res.ok) return { ok: false, error: data.error || 'Could not sync bookmarks.' };
    return { ok: true, bookmarks: data.bookmarks };
  } catch {
    return { ok: false, error: 'Network error syncing bookmarks.' };
  }
}

export async function startBillingCheckout(
  payload: { plan: 'pro' | 'studio' | 'prompt_pack'; interval: BillingInterval | 'one_time' },
  bearerToken?: string | null,
): Promise<{
  ok: boolean;
  checkoutUrl?: string;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      checkoutUrl?: string;
      error?: string;
    };
    if (!res.ok) return { ok: false, error: data.error || 'Checkout failed.' };
    return { ok: true, checkoutUrl: data.checkoutUrl };
  } catch {
    return { ok: false, error: 'Network error starting checkout.' };
  }
}

export async function downloadPromptPack(
  format: 'json' | 'csv',
  bearerToken?: string | null,
): Promise<{ ok: boolean; blob?: Blob; filename?: string; error?: string; upgradeRequired?: boolean }> {
  try {
    const headers: Record<string, string> = {};
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch(`/api/billing/prompt-pack?format=${format}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (res.status === 402 || res.status === 403) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        upgradeRequired: true,
        error: errData.error || 'Curated Prompt Pack purchase required.',
      };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errData.error || 'Prompt pack download failed.' };
    }
    const blob = await res.blob();
    return {
      ok: true,
      blob,
      filename: `bananagallery-curated-prompt-pack.${format}`,
    };
  } catch {
    return { ok: false, error: 'Network error downloading prompt pack.' };
  }
}

export async function requestBatchExport(
  payload: {
    format: 'csv' | 'json';
    items: Array<
      Pick<
        PromptCase,
        'id' | 'titleZh' | 'titleEn' | 'model' | 'aspectRatio' | 'resolution' | 'promptText' | 'imageUrl'
      >
    >;
  },
  bearerToken?: string | null,
): Promise<{ ok: boolean; blob?: Blob; filename?: string; error?: string; upgradeRequired?: boolean }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const res = await fetch('/api/export', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    if (res.status === 402 || res.status === 403) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        upgradeRequired: true,
        error: errData.error || 'Pro membership required for batch export.',
      };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errData.error || 'Export failed.' };
    }
    const blob = await res.blob();
    const ext = payload.format === 'json' ? 'json' : 'csv';
    return {
      ok: true,
      blob,
      filename: `bananagallery-prompts-${new Date().toISOString().slice(0, 10)}.${ext}`,
    };
  } catch {
    return { ok: false, error: 'Network error exporting prompts.' };
  }
}
