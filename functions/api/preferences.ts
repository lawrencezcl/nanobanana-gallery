import {
  checkEdgeRateLimit,
  getClientIp,
  getSubscriberByEmail,
  jsonResponse,
  markSubscriberUnsubscribed,
  resolveRequestBrand,
  updateSubscriberPreferences,
  verifyToken,
  type GrowthContext,
} from './_growthShared';
import {
  escapeEmailHtml,
  normalizeSubscriptionFrequency,
  normalizeSubscriptionTopics,
  SUBSCRIPTION_TOPICS,
} from '../../src/lib/subscriptionLogic';

async function resolveSubscriberFromToken(token: string | null, context: GrowthContext) {
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || !payload.email || (payload.kind !== 'doi_pref' && payload.kind !== 'doi_unsub')) {
    return null;
  }
  const sub = await getSubscriberByEmail(payload.email, context.env);
  return { email: payload.email, sub };
}

function renderPreferencesPage(params: {
  brandName: string;
  email: string;
  token: string;
  topics: string[];
  frequency: 'daily' | 'weekly';
  lang: 'zh' | 'en';
  status: string;
  savedBanner?: string;
}): string {
  const isZh = params.lang === 'zh';
  const selected = new Set(params.topics);
  const topicCheckboxes = SUBSCRIPTION_TOPICS.map((t) => {
    const checked = selected.has(t.slug) ? 'checked' : '';
    return `<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid #e4e4e7;border-radius:10px;cursor:pointer;font-size:13px;background:#ffffff;">
      <input type="checkbox" name="topics" value="${escapeEmailHtml(t.slug)}" ${checked} />
      <span>${escapeEmailHtml(isZh ? t.nameZh : t.nameEn)}</span>
    </label>`;
  }).join('');

  return `<!doctype html>
<html lang="${isZh ? 'zh-CN' : 'en'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${isZh ? '管理订阅偏好' : 'Manage Subscription Preferences'} — ${escapeEmailHtml(params.brandName)}</title>
</head>
<body style="margin:0;padding:32px 16px;background:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18181b;">
  <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:16px;padding:28px;">
    <div style="font-size:12px;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:0.06em;">${escapeEmailHtml(params.brandName)}</div>
    <h1 style="margin:6px 0 8px 0;font-size:22px;">${isZh ? '管理您的提示词灵感订阅' : 'Manage Your Prompt Digest Preferences'}</h1>
    <p style="margin:0 0 18px 0;font-size:13px;color:#52525b;">
      ${isZh ? '当前订阅邮箱：' : 'Subscriber: '}<strong>${escapeEmailHtml(params.email)}</strong>
      &nbsp;&middot;&nbsp;
      ${isZh ? '状态：' : 'Status: '}<strong>${escapeEmailHtml(params.status)}</strong>
    </p>
    ${params.savedBanner ? `<div style="padding:12px 14px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:10px;font-size:13px;font-weight:600;margin-bottom:18px;">${escapeEmailHtml(params.savedBanner)}</div>` : ''}
    <form method="POST" action="/api/preferences">
      <input type="hidden" name="t" value="${escapeEmailHtml(params.token)}" />
      <div style="margin-bottom:18px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${isZh ? '1. 推送频率' : '1. Delivery Cadence'}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <label style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4d4d8;border-radius:10px;font-size:13px;cursor:pointer;">
            <input type="radio" name="frequency" value="weekly" ${params.frequency === 'weekly' ? 'checked' : ''} />
            <span>${isZh ? '每周精选（每周一 09:00）' : 'Weekly Digest (Mondays)'}</span>
          </label>
          <label style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4d4d8;border-radius:10px;font-size:13px;cursor:pointer;">
            <input type="radio" name="frequency" value="daily" ${params.frequency === 'daily' ? 'checked' : ''} />
            <span>${isZh ? '每日灵感（每天 09:00）' : 'Daily Inspiration (09:00 UTC+8)'}</span>
          </label>
        </div>
      </div>

      <div style="margin-bottom:18px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${isZh ? '2. 关注的提示词主题（可多选）' : '2. Favorite Prompt Topics (Multi-Select)'}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:8px;">
          ${topicCheckboxes}
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${isZh ? '3. 邮件语言' : '3. Email Language'}</div>
        <select name="lang" style="padding:8px 12px;border:1px solid #d4d4d8;border-radius:10px;font-size:13px;background:#fff;">
          <option value="zh" ${params.lang === 'zh' ? 'selected' : ''}>简体中文</option>
          <option value="en" ${params.lang === 'en' ? 'selected' : ''}>English</option>
        </select>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border-top:1px solid #e4e4e7;padding-top:16px;">
        <button type="submit" name="action" value="save" style="padding:10px 20px;background:#F5C400;color:#18181b;border:none;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;">
          ${isZh ? '保存订阅设置' : 'Save Preferences'}
        </button>
        <div style="display:flex;gap:12px;align-items:center;">
          <button type="submit" name="action" value="unsubscribe" style="padding:8px 14px;background:transparent;color:#dc2626;border:1px solid #fecaca;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;">
            ${isZh ? '暂停 / 退订所有邮件' : 'Unsubscribe'}
          </button>
          <a href="/" style="font-size:13px;color:#52525b;text-decoration:none;">${isZh ? '返回首页' : 'Back Home'}</a>
        </div>
      </div>
    </form>
  </div>
</body>
</html>`;
}

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const brand = resolveRequestBrand(context.request);
  const url = new URL(context.request.url);
  const token = url.searchParams.get('t');
  const resolved = await resolveSubscriberFromToken(token, context);

  if (!resolved) {
    return url.searchParams.get('format') === 'json'
      ? jsonResponse({ error: 'Invalid or expired preferences token.' }, 400)
      : new Response(
          `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Invalid Link</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;"><h1>订阅管理链接无效或已过期</h1><p><a href="/">返回 ${escapeEmailHtml(brand.brandName)}</a></p></body></html>`,
          { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
        );
  }

  const sub = resolved.sub;
  const topics = sub?.topics || ['all'];
  const frequency = sub?.frequency === 'daily' ? 'daily' : 'weekly';
  const lang: 'zh' | 'en' = sub?.lang === 'en' ? 'en' : 'zh';
  const status = sub?.status || 'confirmed';

  if (url.searchParams.get('format') === 'json') {
    return jsonResponse({ ok: true, email: resolved.email, topics, frequency, lang, status });
  }

  return new Response(
    renderPreferencesPage({
      brandName: brand.brandName,
      email: resolved.email,
      token: token || '',
      topics,
      frequency,
      lang,
      status,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`pref:${ip}`, 20, 15 * 60 * 1000)) {
    return jsonResponse({ error: 'Too many preference updates. Please try again later.' }, 429);
  }

  const brand = resolveRequestBrand(context.request);
  const contentType = context.request.headers.get('content-type') || '';
  let token: string | null = null;
  let rawTopics: unknown = ['all'];
  let rawFreq: unknown = 'weekly';
  let rawLang: unknown = 'zh';
  let action = 'save';
  const isJson = contentType.includes('application/json');

  if (isJson) {
    const body = (await context.request.json().catch(() => ({}))) as {
      t?: string;
      topics?: unknown;
      frequency?: unknown;
      lang?: unknown;
      action?: string;
    };
    token = body.t || null;
    rawTopics = body.topics;
    rawFreq = body.frequency;
    rawLang = body.lang;
    action = body.action || 'save';
  } else {
    const form = await context.request.formData();
    token = String(form.get('t') || '');
    rawTopics = form.getAll('topics').map(String);
    rawFreq = String(form.get('frequency') || 'weekly');
    rawLang = String(form.get('lang') || 'zh');
    action = String(form.get('action') || 'save');
  }

  const resolved = await resolveSubscriberFromToken(token, context);
  if (!resolved) {
    return jsonResponse({ error: 'Invalid or expired preferences token.' }, 400);
  }

  const lang: 'zh' | 'en' = rawLang === 'en' ? 'en' : 'zh';
  if (action === 'unsubscribe') {
    await markSubscriberUnsubscribed(resolved.email, context.env);
    if (isJson) return jsonResponse({ ok: true, status: 'unsubscribed' });
    return new Response(
      renderPreferencesPage({
        brandName: brand.brandName,
        email: resolved.email,
        token: token || '',
        topics: resolved.sub?.topics || ['all'],
        frequency: resolved.sub?.frequency || 'weekly',
        lang,
        status: 'unsubscribed',
        savedBanner: lang === 'zh' ? '已退订所有灵感邮件。您可随时重新保存恢复订阅。' : 'Unsubscribed. Save anytime to re-subscribe.',
      }),
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  const topics = normalizeSubscriptionTopics(rawTopics);
  const frequency = normalizeSubscriptionFrequency(rawFreq);
  const updated = await updateSubscriberPreferences(
    resolved.email,
    { topics, frequency, lang, reactivate: true },
    context.env,
  );

  if (isJson) {
    return jsonResponse({
      ok: true,
      email: resolved.email,
      topics: updated?.topics || topics,
      frequency: updated?.frequency || frequency,
      lang,
      status: updated?.status || 'confirmed',
    });
  }

  return new Response(
    renderPreferencesPage({
      brandName: brand.brandName,
      email: resolved.email,
      token: token || '',
      topics: updated?.topics || topics,
      frequency: updated?.frequency || frequency,
      lang,
      status: updated?.status || 'confirmed',
      savedBanner:
        lang === 'zh'
          ? '订阅偏好已保存！下一期将按您选择的主题与频率推送。'
          : 'Preferences saved! Your next digest will match these topics and cadence.',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
