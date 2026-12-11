import {
  checkEdgeRateLimit,
  getClientIp,
  getOriginUrl,
  jsonResponse,
  resolveRequestBrand,
  sendEmailViaResend,
  signToken,
  validateEmailAddress,
  type GrowthContext,
} from '../_growthShared';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`magic:${ip}`, 10, 15 * 60 * 1000)) {
    return jsonResponse({ error: 'Too many login requests. Please wait 15 minutes.' }, 429);
  }

  let body: { email?: unknown; lang?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const check = validateEmailAddress(body.email);
  if (!check.valid) {
    return jsonResponse({ error: check.error || 'Please enter a valid email address.' }, 400);
  }

  const lang = body.lang === 'en' ? 'en' : 'zh';
  const magicToken = await signToken(
    { kind: 'magic_login', email: check.email, nonce: crypto.randomUUID() },
    context.env,
    15 * 60 * 1000,
  );

  const origin = getOriginUrl(context.request, context.env);
  const brand = resolveRequestBrand(context.request);
  const loginLink = `${origin}/login?t=${encodeURIComponent(magicToken)}`;

  const delivered = await sendEmailViaResend(context.env, {
    to: check.email,
    subject:
      lang === 'zh'
        ? `您的 ${brand.brandName} 安全登录链接（15 分钟有效）`
        : `Your ${brand.brandName} Magic Sign-In Link (valid 15 min)`,
    html: `<p>${lang === 'zh' ? `点击下方一次性安全链接登录您的 ${brand.brandName} 账户：` : `Click the one-time secure link below to sign in to ${brand.brandName}:`}</p><p><a href="${loginLink}">${loginLink}</a></p>`,
  });

  return jsonResponse({
    ok: true,
    message: 'Magic sign-in link sent.',
    verifyPreviewToken: delivered ? undefined : magicToken,
  });
}
