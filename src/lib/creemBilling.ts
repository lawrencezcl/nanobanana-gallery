export type CreemCheckoutPlan = 'pro' | 'studio' | 'prompt_pack';
export type CreemEventPlan = 'free' | 'pro' | 'studio';
export type CreemSubscriptionStatus =
  | 'free'
  | 'active'
  | 'canceled'
  | 'expired';

export interface CreemPlanUpdate {
  shouldUpdate: boolean;
  kind: 'subscription' | 'prompt_pack' | 'none';
  plan: CreemEventPlan;
  status: CreemSubscriptionStatus;
  expiresAt: string | null;
  grantPromptPack: boolean;
  revokePromptPack: boolean;
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyCreemWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  return constantTimeEqualHex(expected, signatureHeader);
}

export function mapCreemEventToEntitlement(evt: {
  eventType?: string;
  plan?: CreemCheckoutPlan | CreemEventPlan;
  periodEndIso?: string | null;
  nowMs?: number;
}): CreemPlanUpdate {
  const now = evt.nowMs ?? Date.now();
  const expiresAt =
    evt.periodEndIso && Number.isFinite(Date.parse(evt.periodEndIso))
      ? new Date(evt.periodEndIso).toISOString()
      : new Date(now + 31 * 24 * 3600 * 1000).toISOString();
  const paidPlan: CreemEventPlan = evt.plan === 'studio' ? 'studio' : 'pro';
  const isPack = evt.plan === 'prompt_pack';

  switch (evt.eventType) {
    case 'checkout.completed':
      if (isPack) {
        return {
          shouldUpdate: true,
          kind: 'prompt_pack',
          plan: 'free',
          status: 'free',
          expiresAt: null,
          grantPromptPack: true,
          revokePromptPack: false,
        };
      }
      return {
        shouldUpdate: true,
        kind: 'subscription',
        plan: paidPlan,
        status: 'active',
        expiresAt,
        grantPromptPack: false,
        revokePromptPack: false,
      };
    case 'subscription.active':
    case 'subscription.paid':
      return {
        shouldUpdate: true,
        kind: 'subscription',
        plan: paidPlan,
        status: 'active',
        expiresAt,
        grantPromptPack: false,
        revokePromptPack: false,
      };
    case 'subscription.canceled':
      return {
        shouldUpdate: true,
        kind: 'subscription',
        plan: paidPlan,
        status: 'canceled',
        expiresAt,
        grantPromptPack: false,
        revokePromptPack: false,
      };
    case 'subscription.expired':
      return {
        shouldUpdate: true,
        kind: 'subscription',
        plan: 'free',
        status: 'expired',
        expiresAt: null,
        grantPromptPack: false,
        revokePromptPack: false,
      };
    case 'refund.created':
      if (isPack) {
        return {
          shouldUpdate: true,
          kind: 'prompt_pack',
          plan: 'free',
          status: 'free',
          expiresAt: null,
          grantPromptPack: false,
          revokePromptPack: true,
        };
      }
      return {
        shouldUpdate: true,
        kind: 'subscription',
        plan: 'free',
        status: 'canceled',
        expiresAt: null,
        grantPromptPack: false,
        revokePromptPack: false,
      };
    default:
      return {
        shouldUpdate: false,
        kind: 'none',
        plan: 'free',
        status: 'free',
        expiresAt: null,
        grantPromptPack: false,
        revokePromptPack: false,
      };
  }
}
