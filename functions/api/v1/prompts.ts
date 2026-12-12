import {
  checkEdgeRateLimit,
  generateRequestId,
  getClientIp,
  getOriginUrl,
  jsonResponse,
  type GrowthEnv,
} from '../_growthShared';

interface PublicApiContext {
  request: Request;
  env: GrowthEnv & {
    ASSETS?: {
      fetch: (input: RequestInfo | URL) => Promise<Response>;
    };
  };
}

interface CompactShardRow {
  id: string;
  tZh?: string;
  tEn?: string;
  img?: string;
  ar?: string;
  res?: string;
  p?: string;
  cat?: number;
  m?: string;
  sn?: string;
  su?: string;
  au?: string;
  q?: number;
  pub?: string;
}

const SLUG_TO_CAT_ID: Record<string, number> = {
  'portraits-selfies': 1,
  'product-ecommerce': 2,
  'posters-layout': 3,
  'illustration-art': 4,
  photography: 5,
  'characters-ip': 6,
  '3d-rendering': 7,
  typography: 8,
  'stickers-assets': 9,
  'scenes-environments': 10,
  'memes-fun': 11,
  'scifi-fantasy': 12,
};

const CAT_ID_TO_SLUG: Record<number, string> = Object.fromEntries(
  Object.entries(SLUG_TO_CAT_ID).map(([slug, id]) => [id, slug]),
);

function detectSimpleContentType(prompt: string): 'ready_prompt' | 'template' | 'structured_prompt' {
  const trimmed = prompt.trim();
  if (
    ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))) &&
    trimmed.includes(':')
  ) {
    return 'structured_prompt';
  }
  if (/\[[A-Z][A-Za-z0-9 _'’\-]{1,36}\]|\{\{[A-Za-z0-9 _\-]{1,32}\}\}/.test(prompt)) {
    return 'template';
  }
  return 'ready_prompt';
}

export async function onRequestGet(context: PublicApiContext): Promise<Response> {
  const requestId = generateRequestId();
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`api_v1_prompts:${ip}`, 60, 60 * 1000)) {
    return jsonResponse(
      { error: 'Rate limit exceeded (60 requests/min).', code: 'RATE_LIMITED', requestId },
      429,
    );
  }

  if (!context.env.ASSETS) {
    return jsonResponse(
      { error: 'Catalog asset binding unavailable.', code: 'SERVICE_UNAVAILABLE', requestId },
      503,
    );
  }

  const url = new URL(context.request.url);
  const query = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 120);
  const categorySlug = (url.searchParams.get('category') || '').trim().toLowerCase();
  const model = (url.searchParams.get('model') || '').trim().toLowerCase();
  const contentTypeFilter = (url.searchParams.get('contentType') || '').trim().toLowerCase();
  const limitRaw = Number(url.searchParams.get('limit') || '20');
  const cursorRaw = Number(url.searchParams.get('cursor') || '0');

  const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 20;
  const cursor = Number.isFinite(cursorRaw) && cursorRaw >= 0 ? Math.floor(cursorRaw) : 0;
  const targetCatId = categorySlug ? SLUG_TO_CAT_ID[categorySlug] ?? null : null;

  if (categorySlug && targetCatId === null) {
    return jsonResponse(
      { error: `Unknown category slug "${categorySlug}".`, code: 'INVALID_CATEGORY', requestId },
      400,
    );
  }

  try {
    const manifestUrl = new URL('/data/catalog-manifest.json', context.request.url);
    const mfRes = await context.env.ASSETS.fetch(new Request(manifestUrl.toString()));
    const manifest = mfRes.ok
      ? ((await mfRes.json()) as {
          catalogVersion?: string;
          generatedAt?: string;
          metrics?: { published_prompts?: number };
          shards?: string[];
        })
      : null;

    // Fetch first shard (1,000 high-ranked records) for fast edge response within Worker CPU limits
    const shardUrl = new URL('/data/shard-00.json', context.request.url);
    const shardRes = await context.env.ASSETS.fetch(new Request(shardUrl.toString()));
    if (!shardRes.ok) {
      return jsonResponse({ error: 'Catalog shard unavailable.', code: 'UPSTREAM_ERROR', requestId }, 502);
    }
    const rows = (await shardRes.json()) as CompactShardRow[];

    const filtered = rows.filter((row) => {
      if (targetCatId !== null && Number(row.cat) !== targetCatId) return false;
      if (model && String(row.m || '').toLowerCase() !== model) return false;
      if (contentTypeFilter && detectSimpleContentType(row.p || '') !== contentTypeFilter) {
        return false;
      }
      if (query) {
        const hay = `${row.tZh || ''} ${row.tEn || ''} ${row.p || ''} ${row.au || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const origin = getOriginUrl(context.request, context.env);
    const page = filtered.slice(cursor, cursor + limit).map((row) => {
      const ct = detectSimpleContentType(row.p || '');
      return {
        id: row.id,
        titleZh: row.tZh || '',
        titleEn: row.tEn || '',
        promptText: row.p || '',
        contentType: ct,
        model: row.m || 'nano-banana-pro',
        category: CAT_ID_TO_SLUG[Number(row.cat || 1)] || 'portraits-selfies',
        aspectRatio: row.ar || '3:4',
        resolution: row.res || '2K',
        qualityScore: row.q ?? 90,
        author: typeof row.au === 'string' && row.au.trim() ? row.au : 'Community Creator',
        sourceSite: row.sn || 'GitHub',
        sourceUrl: row.su || '',
        permalink: `${origin}/prompt/${encodeURIComponent(row.id)}`,
        publishedAt: row.pub || '',
      };
    });

    const nextCursor = cursor + page.length < filtered.length ? String(cursor + page.length) : null;

    return jsonResponse(
      {
        schemaVersion: '1.0',
        requestId,
        catalogVersion: manifest?.catalogVersion || 'v2.1',
        publishedTotal: manifest?.metrics?.published_prompts || 60224,
        matchedInIndex: filtered.length,
        count: page.length,
        nextCursor,
        items: page,
      },
      200,
      {
        'Cache-Control': 'public, max-age=60, s-maxage=300',
      },
    );
  } catch {
    return jsonResponse({ error: 'Failed to query prompt catalog.', code: 'INTERNAL_ERROR', requestId }, 500);
  }
}
