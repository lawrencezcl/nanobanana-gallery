import {
  extractBearerOrCookieToken,
  generateRequestId,
  getOrCreateUser,
  getOriginUrl,
  jsonResponse,
  updateUserPlan,
  verifyCsrfOrigin,
  verifyToken,
  type GrowthContext,
} from '../_growthShared';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  if (!verifyCsrfOrigin(context.request)) {
    return jsonResponse({ error: 'Cross-origin request blocked.', requestId }, 403);
  }

  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) {
    return jsonResponse({ error: 'Please sign in first before starting a plan.', requestId }, 401);
  }

  let body: { plan?: unknown; interval?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.', requestId }, 400);
  }

  const plan = body.plan === 'studio' ? 'studio' : 'pro';
  const interval = body.interval === 'monthly' ? 'monthly' : 'annual';
  const user = await getOrCreateUser(payload.email, context.env);
  const origin = getOriginUrl(context.request, context.env);

  // If Stripe credentials & price IDs are configured, create a real Stripe Checkout Session
  const priceMap: Record<string, string | undefined> = {
    pro_monthly: context.env.STRIPE_PRICE_PRO_MONTHLY,
    pro_annual: context.env.STRIPE_PRICE_PRO_ANNUAL,
    studio_monthly: context.env.STRIPE_PRICE_STUDIO_MONTHLY,
    studio_annual: context.env.STRIPE_PRICE_STUDIO_ANNUAL,
  };
  const priceId = priceMap[`${plan}_${interval}`];

  if (context.env.STRIPE_SECRET_KEY && priceId) {
    const form = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      customer_email: user.email,
      'subscription_data[trial_period_days]': '7',
      'metadata[user_email]': user.email,
      'metadata[plan]': plan,
      success_url: `${origin}/account?upgraded=1`,
      cancel_url: `${origin}/pricing`,
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${context.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const stripeData = (await stripeRes.json().catch(() => ({}))) as {
      url?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok || !stripeData.url) {
      return jsonResponse(
        { error: stripeData.error?.message || 'Stripe Checkout creation failed.' },
        502,
      );
    }
    return jsonResponse({ ok: true, checkoutUrl: stripeData.url });
  }

  // When Stripe secrets aren't bound yet, activate a 7-day trial cleanly so users can experience Pro export & sync
  const trialEnd = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const updated = await updateUserPlan(user.email, plan, trialEnd, context.env);
  return jsonResponse({
    ok: true,
    activatedPreview: true,
    user: updated,
  });
}
