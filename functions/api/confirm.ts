import {
  markSubscriberConfirmed,
  resolveRequestBrand,
  verifyToken,
  type GrowthContext,
} from './_growthShared';

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const brand = resolveRequestBrand(context.request);
  const url = new URL(context.request.url);
  const token = url.searchParams.get('t');
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);

  if (!payload || payload.kind !== 'doi_confirm' || !payload.email) {
    return new Response(
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Link Expired — ${brand.brandName}</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;"><h1>确认链接无效或已过期</h1><p>请返回 <a href="/">${brand.brandName}</a> 重新订阅。</p></body></html>`,
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  await markSubscriberConfirmed(payload.email, context.env);

  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Subscription Confirmed — ${brand.brandName}</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 20px;line-height:1.6;"><h1>订阅已确认 · Subscription Confirmed</h1><p>您已成功订阅 <strong>${brand.brandName}</strong> 每周 10 条精选 Nano Banana 提示词周报。</p><p><a href="/" style="display:inline-block;padding:10px 18px;background:#F5C400;color:#18181B;text-decoration:none;border-radius:10px;font-weight:600;">返回探索 50,224 条提示词 →</a></p></body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
