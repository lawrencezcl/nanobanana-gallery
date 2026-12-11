import {
  markSubscriberUnsubscribed,
  resolveRequestBrand,
  verifyToken,
  type GrowthContext,
} from './_growthShared';

async function handleUnsubscribe(context: GrowthContext): Promise<Response> {
  const brand = resolveRequestBrand(context.request);
  const url = new URL(context.request.url);
  const token = url.searchParams.get('t');
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);

  if (!payload || payload.kind !== 'doi_unsub' || !payload.email) {
    return new Response('Invalid unsubscribe token.', { status: 400 });
  }

  await markSubscriberUnsubscribed(payload.email, context.env);

  if (context.request.method === 'POST') {
    return new Response(null, { status: 204 });
  }

  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Unsubscribed — ${brand.brandName}</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;line-height:1.6;"><h1>已退订周报 · Unsubscribed</h1><p>我们已立即停止向您的邮箱发送每周提示词邮件。<a href="/">返回 ${brand.brandName}</a></p></body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}

export const onRequestGet = handleUnsubscribe;
export const onRequestPost = handleUnsubscribe;
