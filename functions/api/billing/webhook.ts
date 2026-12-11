import {
  jsonResponse,
  updateUserPlan,
  type GrowthContext,
  type MemberPlan,
} from '../_growthShared';

async function verifyStripeSignature(
  rawBody: string,
  sigHeader: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!sigHeader) return false;
  const parts = Object.fromEntries(
    sigHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    }),
  );
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return false;
  // Reject webhooks older than 5 minutes
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${rawBody}`));
  const hex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (hex.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) {
    diff |= hex.charCodeAt(i) ^ v1.charCodeAt(i);
  }
  return diff === 0;
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const webhookSecret = context.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return jsonResponse({ error: 'Stripe webhook secret not configured.' }, 503);
  }

  const rawBody = await context.request.text();
  const sigHeader = context.request.headers.get('stripe-signature');
  const valid = await verifyStripeSignature(rawBody, sigHeader, webhookSecret);
  if (!valid) {
    return jsonResponse({ error: 'Invalid Stripe webhook signature.' }, 400);
  }

  try {
    const evt = JSON.parse(rawBody) as {
      type?: string;
      data?: {
        object?: {
          customer_email?: string;
          metadata?: { user_email?: string; plan?: string };
          current_period_end?: number;
        };
      };
    };
    const obj = evt.data?.object;
    const email = obj?.metadata?.user_email || obj?.customer_email;
    const plan: MemberPlan = obj?.metadata?.plan === 'studio' ? 'studio' : 'pro';

    if (email && evt.type === 'checkout.session.completed') {
      const expiresAt = new Date(Date.now() + 31 * 24 * 3600 * 1000).toISOString();
      await updateUserPlan(email, plan, expiresAt, context.env);
    } else if (email && evt.type === 'customer.subscription.deleted') {
      await updateUserPlan(email, 'free', null, context.env);
    }
  } catch {
    return jsonResponse({ error: 'Malformed webhook payload.' }, 400);
  }

  return jsonResponse({ received: true });
}
