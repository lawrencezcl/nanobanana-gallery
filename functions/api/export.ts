import {
  escapeCsvCell,
  extractBearerOrCookieToken,
  getOrCreateUser,
  jsonResponse,
  verifyToken,
  type GrowthContext,
} from './_growthShared';

interface ExportItem {
  id: string;
  titleZh?: string;
  titleEn?: string;
  model?: string;
  aspectRatio?: string;
  resolution?: string;
  promptText?: string;
  imageUrl?: string;
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) {
    return jsonResponse({ error: 'Sign in required to export prompts.' }, 401);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  // Server-side entitlement check: batch export requires Pro or Studio
  if (user.plan !== 'pro' && user.plan !== 'studio') {
    return jsonResponse(
      { error: 'Pro or Studio plan required for batch CSV/JSON export.' },
      402,
    );
  }

  let body: { format?: unknown; items?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const format = body.format === 'json' ? 'json' : 'csv';
  const maxRows = user.plan === 'studio' ? 10000 : 1000;
  const rawItems = Array.isArray(body.items) ? (body.items as ExportItem[]).slice(0, maxRows) : [];

  if (format === 'json') {
    const cleanItems = rawItems.map((it) => ({
      id: String(it.id || ''),
      titleZh: String(it.titleZh || ''),
      titleEn: String(it.titleEn || ''),
      model: String(it.model || ''),
      aspectRatio: String(it.aspectRatio || ''),
      resolution: String(it.resolution || ''),
      promptText: String(it.promptText || ''),
      permalink: `https://bananagallery.art/prompt/${encodeURIComponent(String(it.id || ''))}`,
      imageUrl: String(it.imageUrl || ''),
    }));
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), count: cleanItems.length, items: cleanItems }, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="bananagallery-prompts.json"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const header = [
    'id',
    'title_zh',
    'title_en',
    'model',
    'aspect_ratio',
    'resolution',
    'prompt_text',
    'permalink',
    'image_url',
  ];
  const rows = rawItems.map((it) => [
    it.id || '',
    it.titleZh || '',
    it.titleEn || '',
    it.model || '',
    it.aspectRatio || '',
    it.resolution || '',
    it.promptText || '',
    `https://bananagallery.art/prompt/${encodeURIComponent(String(it.id || ''))}`,
    it.imageUrl || '',
  ]);
  const csv =
    '\uFEFF' + [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="bananagallery-prompts.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
