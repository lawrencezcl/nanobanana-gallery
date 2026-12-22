import {
  extractBearerOrCookieToken,
  generateRequestId,
  getOrCreateUser,
  jsonResponse,
  userHasPromptPack,
  verifyToken,
  type GrowthContext,
} from '../_growthShared';

interface CategoryLinkItem {
  id: string;
  t?: string;
  te?: string;
  d?: string;
  m?: string;
  c?: string;
}

interface CategoryLinksIndex {
  byCategory?: Record<string, { items?: CategoryLinkItem[] }>;
}

interface CompactShardRow {
  id: string;
  tZh?: string;
  tEn?: string;
  p?: string;
  img?: string;
  m?: string;
  ar?: string;
  res?: string;
  cat?: number;
}

interface CatalogManifest {
  shards?: string[];
}

const PACK_CATEGORIES = ['product-ecommerce', 'photography', 'scifi-fantasy'] as const;
const PACK_CATEGORY_IDS = new Set([2, 5, 12]);
const PACK_SIZE = 500;

async function fetchAssetJson<T>(env: GrowthContext['env'], requestUrl: string, path: string): Promise<T | null> {
  if (!env.ASSETS) return null;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(path, requestUrl).toString()));
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function csvEscape(value: unknown): string {
  let str = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

async function collectPromptPackItems(
  env: GrowthContext['env'],
  requestUrl: string,
): Promise<Array<Record<string, string>>> {
  const items: Array<Record<string, string>> = [];
  const seen = new Set<string>();

  const pushItem = (row: {
    id: string;
    titleZh?: string;
    titleEn?: string;
    promptText?: string;
    model?: string;
    category?: string;
    imageUrl?: string;
    aspectRatio?: string;
    resolution?: string;
  }) => {
    if (!row.id || seen.has(row.id) || items.length >= PACK_SIZE) return;
    seen.add(row.id);
    items.push({
      id: row.id,
      titleZh: row.titleZh || '',
      titleEn: row.titleEn || '',
      promptText: row.promptText || '',
      model: row.model || '',
      category: row.category || '',
      aspectRatio: row.aspectRatio || '',
      resolution: row.resolution || '',
      imageUrl: row.imageUrl || '',
      permalink: `https://bananagallery.art/prompt/${encodeURIComponent(row.id)}`,
    });
  };

  const links = await fetchAssetJson<CategoryLinksIndex>(env, requestUrl, '/data/seo-category-links.json');
  for (const slug of PACK_CATEGORIES) {
    for (const item of links?.byCategory?.[slug]?.items || []) {
      pushItem({
        id: item.id,
        titleZh: item.t,
        titleEn: item.te,
        promptText: item.d,
        model: item.m,
        category: item.c || slug,
      });
    }
  }

  if (items.length < PACK_SIZE) {
    const manifest = await fetchAssetJson<CatalogManifest>(env, requestUrl, '/data/catalog-manifest.json');
    for (const shardName of manifest?.shards || []) {
      if (items.length >= PACK_SIZE) break;
      const rows = await fetchAssetJson<CompactShardRow[]>(env, requestUrl, `/data/${shardName}`);
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (items.length >= PACK_SIZE) break;
        if (!PACK_CATEGORY_IDS.has(Number(row.cat))) continue;
        const category =
          row.cat === 2 ? 'product-ecommerce' : row.cat === 5 ? 'photography' : 'scifi-fantasy';
        pushItem({
          id: row.id,
          titleZh: row.tZh,
          titleEn: row.tEn,
          promptText: row.p,
          model: row.m,
          category,
          imageUrl: row.img,
          aspectRatio: row.ar,
          resolution: row.res,
        });
      }
    }
  }

  return items;
}

export async function onRequestGet(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  const token = extractBearerOrCookieToken(context.request);
  const payload = await verifyToken<{ kind?: string; email?: string }>(token, context.env);
  if (!payload || payload.kind !== 'member_session' || !payload.email) {
    return jsonResponse({ error: 'Sign in required to download the prompt pack.', requestId }, 401);
  }

  const user = await getOrCreateUser(payload.email, context.env);
  if (!userHasPromptPack(user)) {
    return jsonResponse(
      { error: 'Curated Prompt Pack purchase required.', code: 'PAYMENT_REQUIRED', requestId },
      402,
    );
  }

  const url = new URL(context.request.url);
  const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
  const items = await collectPromptPackItems(context.env, context.request.url);

  if (format === 'json') {
    return new Response(
      JSON.stringify(
        {
          schemaVersion: '1.0',
          pack: 'curated-prompt-pack',
          title: 'Top 500 Commercial Studio, Sci-Fi & Cinematic Prompts',
          exportedAt: new Date().toISOString(),
          count: items.length,
          items,
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="bananagallery-curated-prompt-pack.json"',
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
    'prompt_text',
    'model',
    'category',
    'aspect_ratio',
    'resolution',
    'permalink',
    'image_url',
  ];
  const rows = items.map((item) => [
    item.id,
    item.titleZh,
    item.titleEn,
    item.promptText,
    item.model,
    item.category,
    item.aspectRatio,
    item.resolution,
    item.permalink,
    item.imageUrl,
  ]);
  const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="bananagallery-curated-prompt-pack.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
