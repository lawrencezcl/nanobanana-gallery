import {
  getOriginUrl,
  getSubscriberByEmail,
  markSubscriberConfirmed,
  resolveRequestBrand,
  verifyToken,
  type GrowthContext,
} from './_growthShared';
import { escapeEmailHtml, formatTopicLabels } from '../../src/lib/subscriptionLogic';

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const brand = resolveRequestBrand(context.request);
  const url = new URL(context.request.url);
  const token = url.searchParams.get('t');
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);

  if (!payload || payload.kind !== 'doi_confirm' || !payload.email) {
    return new Response(
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link Expired — ${escapeEmailHtml(brand.brandName)}</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;line-height:1.6;"><h1>确认链接无效或已过期</h1><p>请返回 <a href="/">${escapeEmailHtml(brand.brandName)}</a> 重新订阅。</p></body></html>`,
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  await markSubscriberConfirmed(payload.email, context.env);
  const sub = await getSubscriberByEmail(payload.email, context.env);
  const lang: 'zh' | 'en' = sub?.lang === 'en' ? 'en' : 'zh';
  const topics = sub?.topics || ['all'];
  const freq = sub?.frequency === 'daily' ? 'daily' : 'weekly';
  const topicLabels = formatTopicLabels(topics, lang).join(' · ');
  const cadenceLabel =
    lang === 'zh'
      ? freq === 'daily'
        ? '每日灵感（每天 09:00）'
        : '每周精选（每周一 09:00）'
      : freq === 'daily'
        ? 'Daily Digest (09:00 UTC+8)'
        : 'Weekly Digest (Mondays)';
  const origin = getOriginUrl(context.request, context.env);
  const manageUrl = sub?.prefToken
    ? `${origin}/api/preferences?t=${encodeURIComponent(sub.prefToken)}`
    : null;

  return new Response(
    `<!doctype html><html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Subscription Confirmed — ${escapeEmailHtml(brand.brandName)}</title></head>
    <body style="margin:0;padding:40px 20px;background:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18181b;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;line-height:1.65;">
        <div style="font-size:12px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.06em;">Subscription Active</div>
        <h1 style="margin:8px 0 12px 0;font-size:22px;">${lang === 'zh' ? '订阅已确认 · 欢迎加入' : 'Subscription Confirmed'}</h1>
        <p style="font-size:14px;color:#3f3f46;">
          ${lang === 'zh' ? `您已成功订阅 <strong>${escapeEmailHtml(brand.brandName)}</strong> 专业 Nano Banana 3 提示词灵感邮件：` : `You are now subscribed to <strong>${escapeEmailHtml(brand.brandName)}</strong> curated Nano Banana 3 prompts:`}
        </p>
        <div style="background:#f4f4f5;border-radius:12px;padding:14px 16px;font-size:13px;margin:16px 0 22px 0;">
          <div><strong>${lang === 'zh' ? '订阅邮箱：' : 'Email: '}</strong>${escapeEmailHtml(payload.email)}</div>
          <div><strong>${lang === 'zh' ? '订阅主题：' : 'Topics: '}</strong>${escapeEmailHtml(topicLabels)}</div>
          <div><strong>${lang === 'zh' ? '推送频率：' : 'Frequency: '}</strong>${escapeEmailHtml(cadenceLabel)}</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <a href="/" style="display:inline-block;padding:10px 18px;background:#F5C400;color:#18181b;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">${lang === 'zh' ? '返回探索 80,160 条提示词 →' : 'Explore 80,160 Prompts →'}</a>
          ${manageUrl ? `<a href="${escapeEmailHtml(manageUrl)}" style="display:inline-block;padding:10px 16px;border:1px solid #d4d4d8;color:#18181b;text-decoration:none;border-radius:10px;font-weight:600;font-size:13px;">${lang === 'zh' ? '调整主题与频率' : 'Manage Topics & Frequency'}</a>` : ''}
        </div>
      </div>
    </body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
