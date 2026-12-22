import {
  extractBearerOrCookieToken,
  generateRequestId,
  getCreemApiBaseUrl,
  getOrCreateUser,
  getOriginUrl,
  jsonResponse,
  normalizeCreemInterval,
  resolveCreemProductId,
  verifyCsrfOrigin,
  verifyToken,
  type CreemCheckoutPlan,
  type GrowthContext,
} from '../_growthShared';

function parseCheckoutPlan(raw: unknown): CreemCheckoutPlan | null {
  if (raw === 'pro' || raw === 'studio' || raw === 'prompt_pack') return raw;
  return null;
}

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

  const plan = parseCheckoutPlan(body.plan);
  if (!plan) {
    return jsonResponse({ error: 'Unsupported billing plan.', requestId }, 400);
  }

  const interval = normalizeCreemInterval(body.interval, plan);
  const apiKey = context.env.CREEM_API_KEY?.trim();
  const productId = resolveCreemProductId(context.env, plan, interval);
  if (!apiKey || !productId) {
    return jsonResponse({ error: 'Billing is temporarily unavailable', requestId }, 503);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  const origin = getOriginUrl(context.request, context.env);
  const successUrl =
    plan === 'prompt_pack' ? `${origin}/account?pack=1` : `${origin}/account?upgraded=1`;

  const checkoutBody: Record<string, unknown> = {
    product_id: productId,
    request_id: requestId,
    success_url: successUrl,
    metadata: {
      user_id: user.id,
      email: user.email,
      plan,
      interval,
    },
  };
  if (user.email) {
    checkoutBody.customer = { email: user.email };
  }

  const creemRes = await fetch(`${getCreemApiBaseUrl(context.env)}/v1/checkouts`, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(checkoutBody),
  });

  const creemData = (await creemRes.json().catch(() => ({}))) as {
    checkout_url?: string;
    error?: string;
    message?: string;
  };
  if (!creemRes.ok || !creemData.checkout_url) {
    return jsonResponse(
      { error: creemData.message || creemData.error || 'Creem checkout creation failed.', requestId },
      502,
    );
  }

  return jsonResponse({ ok: true, checkoutUrl: creemData.checkout_url });
}
