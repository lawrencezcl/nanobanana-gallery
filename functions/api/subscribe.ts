import {
  checkEdgeRateLimit,
  getClientIp,
  getOriginUrl,
  jsonResponse,
  resolveRequestBrand,
  sendEmailViaResend,
  signToken,
  upsertSubscriber,
  validateEmailAddress,
  type GrowthContext,
} from './_growthShared';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`sub:${ip}`, 10, 15 * 60 * 1000)) {
    return jsonResponse({ error: 'Too many subscription attempts. Please try again later.' }, 429);
  }

  let body: { email?: unknown; lang?: unknown; source?: unknown; consent?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const check = validateEmailAddress(body.email);
  if (!check.valid) {
    return jsonResponse({ error: check.error || 'Invalid email address.' }, 400);
  }

  if (body.consent !== true) {
    return jsonResponse({ error: 'Explicit email consent is required.' }, 400);
  }

  const lang = body.lang === 'en' ? 'en' : 'zh';
  const source = typeof body.source === 'string' ? body.source.slice(0, 40) : 'footer';

  const confirmToken = await signToken(
    { kind: 'doi_confirm', email: check.email },
    context.env,
    7 * 24 * 3600 * 1000,
  );
  const unsubToken = await signToken(
    { kind: 'doi_unsub', email: check.email },
    context.env,
    365 * 24 * 3600 * 1000,
  );

  const { alreadyConfirmed } = await upsertSubscriber(
    {
      id: `sub_${crypto.randomUUID().slice(0, 12)}`,
      email: check.email,
      lang,
      source,
      status: 'pending',
      confirmToken,
      unsubToken,
      createdAt: new Date().toISOString(),
    },
    context.env,
  );

  if (alreadyConfirmed) {
    return jsonResponse({
      ok: true,
      status: 'already_confirmed',
      message: 'Already subscribed.',
    });
  }

  const origin = getOriginUrl(context.request, context.env);
  const brand = resolveRequestBrand(context.request);
  const confirmUrl = `${origin}/api/confirm?t=${encodeURIComponent(confirmToken)}`;
  const unsubUrl = `${origin}/api/unsubscribe?t=${encodeURIComponent(unsubToken)}`;

  const delivered = await sendEmailViaResend(context.env, {
    to: check.email,
    subject:
      lang === 'zh'
        ? `请确认订阅 ${brand.brandName} 每周 10 条精选提示词`
        : `Confirm your ${brand.brandName} weekly prompt digest`,
    html: `<p>${lang === 'zh' ? '请点击下方链接完成双确认订阅：' : 'Click below to confirm your weekly prompt digest subscription:'}</p><p><a href="${confirmUrl}">${confirmUrl}</a></p>`,
    unsubUrl,
  });

  return jsonResponse({
    ok: true,
    status: 'pending_confirmation',
    message: 'Confirmation email queued.',
    // Only return instant preview link when RESEND_API_KEY is not configured yet
    confirmPreviewUrl: delivered ? undefined : confirmUrl,
  });
}
