import {
  checkAndRecordWebhookEvent,
  generateRequestId,
  getOrCreateUser,
  grantPromptPack,
  jsonResponse,
  mapCreemProductIdToPlan,
  revokePromptPack,
  updateUserPlan,
  type CreemCheckoutPlan,
  type GrowthContext,
  type MemberPlan,
} from '../_growthShared';

interface CreemCustomer {
  email?: string;
}

interface CreemProductRef {
  id?: string;
}

interface CreemMetadata {
  user_id?: string;
  email?: string;
  plan?: string;
  interval?: string;
}

interface CreemSubscriptionObject {
  id?: string;
  status?: string;
  current_period_end_date?: string;
  current_period_end?: number | string;
  product?: string | CreemProductRef;
  customer?: string | CreemCustomer;
  metadata?: CreemMetadata;
}

interface CreemCheckoutObject {
  id?: string;
  request_id?: string;
  product?: string | CreemProductRef;
  customer?: string | CreemCustomer;
  metadata?: CreemMetadata;
  order?: { id?: string; product?: string };
  subscription?: CreemSubscriptionObject | string;
}

interface CreemRefundObject {
  id?: string;
  customer?: string | CreemCustomer;
  checkout?: CreemCheckoutObject;
  subscription?: CreemSubscriptionObject | string;
  order?: { id?: string; product?: string };
  metadata?: CreemMetadata;
}

interface CreemWebhookEvent {
  id?: string;
  eventType?: string;
  type?: string;
  object?: CreemCheckoutObject & CreemSubscriptionObject & CreemRefundObject;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function readEmail(value: unknown): string | null {
  if (typeof value === 'string' && value.includes('@')) return value.trim().toLowerCase();
  const rec = asRecord(value);
  if (rec && typeof rec.email === 'string' && rec.email.includes('@')) {
    return rec.email.trim().toLowerCase();
  }
  return null;
}

function readProductId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  const rec = asRecord(value);
  if (rec && typeof rec.id === 'string' && rec.id.trim()) return rec.id.trim();
  return null;
}

function readPeriodEndIso(obj: CreemWebhookEvent['object']): string {
  const raw =
    obj?.current_period_end_date ||
    (typeof obj?.subscription === 'object' ? obj.subscription?.current_period_end_date : undefined);
  if (typeof raw === 'string' && Number.isFinite(Date.parse(raw))) {
    return new Date(raw).toISOString();
  }
  const numeric =
    typeof obj?.current_period_end === 'number'
      ? obj.current_period_end
      : typeof obj?.current_period_end === 'string'
        ? Number(obj.current_period_end)
        : Number.NaN;
  if (Number.isFinite(numeric) && numeric > 0) {
    const ms = numeric > 1e12 ? numeric : numeric * 1000;
    return new Date(ms).toISOString();
  }
  return new Date(Date.now() + 31 * 24 * 3600 * 1000).toISOString();
}

function resolvePlanFromEvent(
  env: GrowthContext['env'],
  obj: CreemWebhookEvent['object'],
): { plan: CreemCheckoutPlan; interval: string } {
  const metadataPlan = obj?.metadata?.plan || obj?.checkout?.metadata?.plan;
  if (metadataPlan === 'prompt_pack' || metadataPlan === 'studio' || metadataPlan === 'pro') {
    return {
      plan: metadataPlan,
      interval: obj?.metadata?.interval || obj?.checkout?.metadata?.interval || 'yearly',
    };
  }
  const productId =
    readProductId(obj?.product) ||
    readProductId(obj?.order?.product) ||
    readProductId(obj?.checkout?.product) ||
    (typeof obj?.subscription === 'object' ? readProductId(obj.subscription.product) : null);
  return mapCreemProductIdToPlan(env, productId) || { plan: 'pro', interval: 'yearly' };
}

function resolveEmail(obj: CreemWebhookEvent['object']): string | null {
  return (
    readEmail(obj?.metadata?.email) ||
    readEmail(obj?.customer) ||
    readEmail(obj?.checkout?.metadata?.email) ||
    readEmail(obj?.checkout?.customer) ||
    (typeof obj?.subscription === 'object' ? readEmail(obj.subscription.customer) : null) ||
    (typeof obj?.subscription === 'object' ? readEmail(obj.subscription.metadata?.email) : null)
  );
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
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

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyCreemSignature(
  rawBody: string,
  sigHeader: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!sigHeader) return false;
  const provided = sigHeader.trim().toLowerCase();
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  return constantTimeEqual(expected, provided);
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  const webhookSecret = context.env.CREEM_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return jsonResponse({ error: 'Billing is temporarily unavailable', requestId }, 503);
  }

  const rawBody = await context.request.text();
  const sigHeader = context.request.headers.get('creem-signature');
  const valid = await verifyCreemSignature(rawBody, sigHeader, webhookSecret);
  if (!valid) {
    return jsonResponse({ error: 'Invalid Creem webhook signature.', requestId }, 401);
  }

  try {
    const evt = JSON.parse(rawBody) as CreemWebhookEvent;
    const eventType = evt.eventType || evt.type || 'unknown';
    const obj = evt.object;

    if (evt.id) {
      const dedup = await checkAndRecordWebhookEvent(evt.id, eventType, context.env);
      if (dedup.alreadyProcessed) {
        return jsonResponse({ received: true, duplicate: true, eventId: evt.id, requestId });
      }
    }

    if (eventType === 'checkout.completed') {
      const entitlementKeys = [
        obj?.order?.id ? `order:${obj.order.id}` : null,
        obj?.id ? `checkout:${obj.id}` : null,
        typeof obj?.subscription === 'object' && obj.subscription.id
          ? `subscription:${obj.subscription.id}:checkout`
          : null,
      ].filter((key): key is string => Boolean(key));

      for (const key of entitlementKeys) {
        const dedup = await checkAndRecordWebhookEvent(key, eventType, context.env);
        if (dedup.alreadyProcessed) {
          return jsonResponse({ received: true, duplicate: true, entitlementKey: key, requestId });
        }
      }
    }

    const email = resolveEmail(obj);
    if (!email) {
      return jsonResponse({ received: true, ignored: true, reason: 'missing_email', requestId });
    }

    await getOrCreateUser(email, context.env);
    const resolved = resolvePlanFromEvent(context.env, obj);
    const paidPlan: MemberPlan = resolved.plan === 'studio' ? 'studio' : 'pro';
    const periodEndIso = readPeriodEndIso(obj);

    if (eventType === 'checkout.completed') {
      if (resolved.plan === 'prompt_pack') {
        await grantPromptPack(email, context.env);
      } else {
        await updateUserPlan(email, paidPlan, periodEndIso, context.env, 'active');
      }
    } else if (eventType === 'subscription.active' || eventType === 'subscription.paid') {
      await updateUserPlan(email, paidPlan, periodEndIso, context.env, 'active');
    } else if (eventType === 'subscription.canceled') {
      await updateUserPlan(email, paidPlan, periodEndIso, context.env, 'canceled');
    } else if (eventType === 'subscription.expired') {
      await updateUserPlan(email, 'free', null, context.env, 'expired');
    } else if (eventType === 'refund.created') {
      if (resolved.plan === 'prompt_pack') {
        await revokePromptPack(email, context.env);
      } else {
        await updateUserPlan(email, 'free', null, context.env, 'canceled');
      }
    }
  } catch {
    return jsonResponse({ error: 'Malformed webhook payload.', requestId }, 400);
  }

  return jsonResponse({ received: true, requestId });
}
