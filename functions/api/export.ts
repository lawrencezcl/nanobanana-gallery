import {
  computeServerEntitlements,
  escapeCsvCell,
  extractBearerOrCookieToken,
  generateRequestId,
  getOriginUrl,
  getOrCreateUser,
  jsonResponse,
  verifyCsrfOrigin,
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
  const requestId = generateRequestId();
  if (!verifyCsrfOrigin(context.request)) {
    return jsonResponse({ error: 'Cross-site request blocked.', code: 'CSRF_ORIGIN_MISMATCH', requestId }, 403);
  }

  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) {
    return jsonResponse({ error: 'Sign in required to export prompts.', code: 'UNAUTHORIZED', requestId }, 401);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  const entitlements = computeServerEntitlements(user);
  // Server-side entitlement check: batch export requires active Pro or Studio
  if (!entitlements.canBatchExport) {
    return jsonResponse(
      {
        error: 'Pro or Studio plan required for batch CSV/JSON export.',
        code: 'PAYMENT_REQUIRED',
        requestId,
      },
      402,
    );
  }

  let body: { format?: unknown; items?: unknown };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.', code: 'INVALID_BODY', requestId }, 400);
  }

  const origin = getOriginUrl(context.request, context.env);
  const format = body.format === 'json' ? 'json' : 'csv';
  const rawItems = Array.isArray(body.items)
    ? (body.items as ExportItem[]).slice(0, entitlements.maxExportRows)
    : [];

  if (format === 'json') {
    const cleanItems = rawItems.map((it) => ({
      id: String(it.id || ''),
      titleZh: String(it.titleZh || ''),
      titleEn: String(it.titleEn || ''),
      model: String(it.model || ''),
      aspectRatio: String(it.aspectRatio || ''),
      resolution: String(it.resolution || ''),
      promptText: String(it.promptText || ''),
      permalink: `${origin}/prompt/${encodeURIComponent(String(it.id || ''))}`,
      imageUrl: String(it.imageUrl || ''),
    }));
    return new Response(
      JSON.stringify(
        {
          schemaVersion: '1.0',
          requestId,
          exportedAt: new Date().toISOString(),
          count: cleanItems.length,
          items: cleanItems,
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="bananagallery-prompts.json"',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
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
    `${origin}/prompt/${encodeURIComponent(String(it.id || ''))}`,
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
