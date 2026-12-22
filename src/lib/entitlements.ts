export type BillingPlan = 'free' | 'pro' | 'studio';

export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'unpaid'
  | 'expired';

export interface ServerEntitlements {
  effectivePlan: BillingPlan;
  status: SubscriptionStatus;
  maxBookmarks: number;
  canBatchExport: boolean;
  maxExportRows: number;
  monthlyApiQuota: number;
  teamSeats: number;
  canManageApiKeys: boolean;
}

export interface PlanInput {
  plan: BillingPlan;
  planExpiresAt: string | null;
  subscriptionStatus?: SubscriptionStatus;
  nowMs?: number;
}

/**
 * Pure server-side entitlement resolver.
 * Never trusts client-supplied flags; downgrades expired, unpaid, or canceled-past-period plans to free.
 */
export function resolveServerEntitlements(input: PlanInput): ServerEntitlements {
  const now = input.nowMs ?? Date.now();
  const expiresMs = input.planExpiresAt ? Date.parse(input.planExpiresAt) : Number.NaN;
  const isExpired = Number.isFinite(expiresMs) && expiresMs <= now;

  let status: SubscriptionStatus = input.subscriptionStatus ?? (input.plan === 'free' ? 'free' : 'active');
  if (input.plan === 'free') {
    status = 'free';
  } else if (isExpired) {
    status = 'expired';
  }

  const paidAccessActive =
    input.plan !== 'free' &&
    !isExpired &&
    (status === 'active' || status === 'trialing' || status === 'canceled');

  const effectivePlan: BillingPlan = paidAccessActive ? input.plan : 'free';

  if (effectivePlan === 'studio') {
    return {
      effectivePlan: 'studio',
      status,
      maxBookmarks: 10000,
      canBatchExport: true,
      maxExportRows: 10000,
      monthlyApiQuota: 10000,
      teamSeats: 5,
      canManageApiKeys: true,
    };
  }

  if (effectivePlan === 'pro') {
    return {
      effectivePlan: 'pro',
      status,
      maxBookmarks: 5000,
      canBatchExport: true,
      maxExportRows: 1000,
      monthlyApiQuota: 1000,
      teamSeats: 1,
      canManageApiKeys: true,
    };
  }

  return {
    effectivePlan: 'free',
    status,
    maxBookmarks: 50,
    canBatchExport: false,
    maxExportRows: 0,
    monthlyApiQuota: 0,
    teamSeats: 1,
    canManageApiKeys: false,
  };
}

/**
 * Validates that a user-submitted public URL uses strictly https:// and does not point to
 * loopback, localhost, or private/link-local network addresses (SSRF protection).
 */
export function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

export { mapCreemEventToEntitlement, verifyCreemWebhookSignature } from './creemBilling';
