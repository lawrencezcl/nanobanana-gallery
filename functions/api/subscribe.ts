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
import {
  escapeEmailHtml,
  formatTopicLabels,
  normalizeSubscriptionFrequency,
  normalizeSubscriptionTopics,
} from '../../src/lib/subscriptionLogic';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`sub:${ip}`, 10, 15 * 60 * 1000)) {
    return jsonResponse({ error: 'Too many subscription attempts. Please try again later.' }, 429);
  }

  let body: {
    email?: unknown;
    lang?: unknown;
    source?: unknown;
    consent?: unknown;
    topics?: unknown;
    frequency?: unknown;
  };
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

  const lang: 'zh' | 'en' = body.lang === 'en' ? 'en' : 'zh';
  const source = typeof body.source === 'string' ? body.source.slice(0, 40) : 'footer';
  const topics = normalizeSubscriptionTopics(body.topics);
  const frequency = normalizeSubscriptionFrequency(body.frequency);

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
  const prefToken = await signToken(
    { kind: 'doi_pref', email: check.email },
    context.env,
    365 * 24 * 3600 * 1000,
  );

  const { alreadyConfirmed, record } = await upsertSubscriber(
    {
      id: `sub_${crypto.randomUUID().slice(0, 12)}`,
      email: check.email,
      lang,
      source,
      status: 'pending',
      topics,
      frequency,
      confirmToken,
      unsubToken,
      prefToken,
      createdAt: new Date().toISOString(),
    },
    context.env,
  );

  const origin = getOriginUrl(context.request, context.env);
  const brand = resolveRequestBrand(context.request);
  const manageUrl = `${origin}/api/preferences?t=${encodeURIComponent(record.prefToken || prefToken)}`;

  if (alreadyConfirmed) {
    return jsonResponse({
      ok: true,
      status: 'already_confirmed',
      topics: record.topics,
      frequency: record.frequency,
      manageUrl,
      message: 'Subscription preferences updated.',
    });
  }

  const confirmUrl = `${origin}/api/confirm?t=${encodeURIComponent(confirmToken)}`;
  const unsubUrl = `${origin}/api/unsubscribe?t=${encodeURIComponent(unsubToken)}`;
  const topicLabels = formatTopicLabels(topics, lang).join(' · ');
  const cadenceLabel =
    lang === 'zh'
      ? frequency === 'daily'
        ? '每日精选（每天 09:00）'
        : '每周精选（每周一 09:00）'
      : frequency === 'daily'
        ? 'Daily Digest (09:00 UTC+8)'
        : 'Weekly Digest (Mondays)';

  const confirmHtml = `<!doctype html><html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><body style="margin:0;padding:24px;background:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18181b;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;padding:28px;">
      <div style="font-size:12px;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:0.06em;">${escapeEmailHtml(brand.brandName)}</div>
      <h1 style="font-size:20px;margin:8px 0 12px 0;">${lang === 'zh' ? '请确认您的主题灵感订阅' : 'Confirm Your Topic Prompt Digest'}</h1>
      <p style="font-size:14px;line-height:1.6;color:#3f3f46;">
        ${lang === 'zh' ? '您即将订阅以下主题的专业 Nano Banana 3 提示词灵感：' : 'You are subscribing to curated Nano Banana 3 prompts for:'}
      </p>
      <div style="background:#f4f4f5;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.6;margin:12px 0 18px 0;">
        <div><strong>${lang === 'zh' ? '关注主题：' : 'Topics: '}</strong>${escapeEmailHtml(topicLabels)}</div>
        <div><strong>${lang === 'zh' ? '推送频率：' : 'Cadence: '}</strong>${escapeEmailHtml(cadenceLabel)}</div>
      </div>
      <p><a href="${escapeEmailHtml(confirmUrl)}" style="display:inline-block;padding:12px 20px;background:#F5C400;color:#18181b;font-weight:700;text-decoration:none;border-radius:10px;">${lang === 'zh' ? '立即确认订阅 →' : 'Confirm Subscription →'}</a></p>
      <p style="font-size:12px;color:#71717a;margin-top:20px;">
        ${lang === 'zh' ? '可随时修改主题/频率或一键退订：' : 'Update preferences or unsubscribe anytime: '}
        <a href="${escapeEmailHtml(manageUrl)}" style="color:#18181b;">${lang === 'zh' ? '管理订阅偏好' : 'Manage Preferences'}</a> &middot;
        <a href="${escapeEmailHtml(unsubUrl)}" style="color:#71717a;">${lang === 'zh' ? '退订' : 'Unsubscribe'}</a>
      </p>
    </div>
  </body></html>`;

  const delivered = await sendEmailViaResend(context.env, {
    to: check.email,
    subject:
      lang === 'zh'
        ? `请确认订阅 ${brand.brandName} · ${frequency === 'daily' ? '每日' : '每周'}主题提示词灵感`
        : `Confirm your ${brand.brandName} ${frequency} topic prompt digest`,
    html: confirmHtml,
    unsubUrl,
  });

  return jsonResponse({
    ok: true,
    status: 'pending_confirmation',
    topics,
    frequency,
    manageUrl,
    delivered,
    message: delivered ? 'Confirmation email sent.' : 'Subscription saved — confirm below.',
    confirmPreviewUrl: delivered ? undefined : confirmUrl,
  });
}
