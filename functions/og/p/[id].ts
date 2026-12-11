/**
 * Dynamic Per-Prompt Branded OpenGraph Card Generator (/og/p/:id or /og/p/:id.svg)
 *
 * Returns a crisp 1200x630 editorial SVG social share card for any prompt ID,
 * ensuring every one of the 50,224 prompt detail pages has a unique og:image
 * with strong visual branding and zero repeated fallback images.
 */

interface OgEnv {
  ASSETS?: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
}

interface OgContext {
  request: Request;
  env: OgEnv;
  params: { id?: string };
}

interface EdgePromptRecord {
  t: string;
  te: string;
  d: string;
  p?: string;
  i: string;
  c: string;
  cn: string;
  ce: string;
  m: string;
  ar?: string;
  res?: string;
  au?: string;
  dt: string;
}

let cachedIndex: Record<string, EdgePromptRecord> | null = null;

async function getPromptRecord(
  env: OgEnv,
  requestUrl: string,
  id: string,
): Promise<EdgePromptRecord | null> {
  if (!cachedIndex && env.ASSETS) {
    try {
      const res = await env.ASSETS.fetch(new Request(new URL('/data/seo-prompt-index.json', requestUrl).toString()));
      if (res.ok) {
        cachedIndex = (await res.json()) as Record<string, EdgePromptRecord>;
      }
    } catch {
      cachedIndex = null;
    }
  }
  return cachedIndex?.[id] || null;
}

function escapeXml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && cleaned.length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(0, maxChars - 1))}…`;
  }
  return lines;
}

function resolveOgBrand(requestUrl: string): { stem: string; tld: string; domain: string } {
  try {
    const host = new URL(requestUrl).hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'bananagallery.site') return { stem: 'BananaGallery', tld: '.site', domain: 'bananagallery.site' };
    if (host === 'bananagallery.cn') return { stem: 'BananaGallery', tld: '.cn', domain: 'bananagallery.cn' };
    if (host === 'nanobananagallery.com') return { stem: 'NanoBananaGallery', tld: '.com', domain: 'nanobananagallery.com' };
    if (host === 'bananagallery.art') return { stem: 'BananaGallery', tld: '.art', domain: 'bananagallery.art' };
    if (host && host.includes('.') && !host.endsWith('.pages.dev') && !host.endsWith('.run.app')) {
      const idx = host.lastIndexOf('.');
      return { stem: host.slice(0, idx), tld: host.slice(idx), domain: host };
    }
  } catch {
    // fallback below
  }
  return { stem: 'BananaGallery', tld: '.art', domain: 'bananagallery.art' };
}

export async function onRequestGet(context: OgContext): Promise<Response> {
  const rawParam = String(context.params.id || 'prompt').replace(/\.svg$/i, '');
  const cleanId = decodeURIComponent(rawParam).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64) || 'prompt';
  const rec = await getPromptRecord(context.env, context.request.url, cleanId);
  const brand = resolveOgBrand(context.request.url);

  const title = rec ? (rec.te || rec.t || `Prompt ${cleanId}`) : `Nano Banana Prompt · ${cleanId}`;
  const snippet = rec
    ? (rec.p || rec.d || 'Curated Nano Banana 3 & Pro text-to-image prompt with anatomy breakdown.')
    : 'Explore 50,224 curated Nano Banana 3, Pro & 2.1 AI image prompts with bilingual search and one-click copy.';
  const model = rec?.m || 'nano-banana-3';
  const category = rec?.ce || 'AI Visual Archive';
  const specs = `${rec?.ar || '3:4'} · ${rec?.res || '4K'}`;

  const titleLines = wrapLines(title, 34, 2);
  const promptLines = wrapLines(snippet, 66, 3);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090B" />
      <stop offset="100%" stop-color="#18181B" />
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#F5C400" />
      <stop offset="100%" stop-color="#FDE047" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)" />
  <rect x="0" y="0" width="1200" height="8" fill="url(#accent)" />
  <g stroke="#27272A" stroke-width="1" opacity="0.55">
    <line x1="72" y1="0" x2="72" y2="630" />
    <line x1="1128" y1="0" x2="1128" y2="630" />
    <line x1="0" y1="104" x2="1200" y2="104" />
    <line x1="0" y1="536" x2="1200" y2="536" />
  </g>
  <rect x="72" y="42" width="14" height="36" rx="3" fill="#F5C400" />
  <text x="102" y="69" fill="#FAFAFA" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" letter-spacing="-0.5">${escapeXml(brand.stem)}<tspan fill="#A1A1AA" font-weight="500">${escapeXml(brand.tld)}</tspan></text>
  <text x="1128" y="68" text-anchor="end" fill="#F5C400" font-family="ui-monospace, SFMono-Regular, monospace" font-size="18" font-weight="600">${escapeXml(cleanId.toUpperCase())}</text>

  <text x="72" y="158" fill="#F5C400" font-family="ui-monospace, SFMono-Regular, monospace" font-size="17" font-weight="600" letter-spacing="1">${escapeXml(category.toUpperCase())} · ${escapeXml(model.toUpperCase())} · ${escapeXml(specs)}</text>

  ${titleLines
    .map(
      (line, idx) =>
        `<text x="72" y="${234 + idx * 62}" fill="#FAFAFA" font-family="system-ui, -apple-system, sans-serif" font-size="48" font-weight="700" letter-spacing="-1">${escapeXml(line)}</text>`,
    )
    .join('\n  ')}

  <rect x="72" y="346" width="1056" height="152" rx="16" fill="#111114" stroke="#27272A" stroke-width="1.5" />
  ${promptLines
    .map(
      (line, idx) =>
        `<text x="104" y="${396 + idx * 36}" fill="#D4D4D8" font-family="ui-monospace, SFMono-Regular, monospace" font-size="22">${escapeXml(line)}</text>`,
    )
    .join('\n  ')}

  <text x="72" y="588" fill="#A1A1AA" font-family="system-ui, -apple-system, sans-serif" font-size="18">50,224 Curated Nano Banana 3 &amp; Pro AI Image Prompts · Bilingual Search &amp; One-Click Copy</text>
  <text x="1128" y="588" text-anchor="end" fill="#FAFAFA" font-family="ui-monospace, SFMono-Regular, monospace" font-size="18" font-weight="600">${escapeXml(brand.domain)}</text>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      Vary: 'Host',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
