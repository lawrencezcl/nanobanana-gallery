/**
 * Cloudflare Pages Edge SEO, Pre-rendering & Security Middleware (v2.1 Multi-Domain)
 *
 * 1. Canonical 301 redirects:
 *    - www.<bound-domain> -> <bound-domain> across all bound custom domains
 *    - /sitemap-images.xml, /image-sitemap.xml, /sitemap-index.xml -> /sitemap.xml
 * 2. Multi-domain dynamic brand & canonical host resolution:
 *    - bananagallery.art -> BananaGallery.art
 *    - bananagallery.site -> BananaGallery.site
 *    - bananagallery.cn -> BananaGallery.cn
 *    - nanobananagallery.com -> NanoBananaGallery.com
 *    - Rewrites HTML metadata, JSON-LD, noscript, Edge-SSR `#root`, robots.txt, sitemap.xml, rss.xml, and llms.txt
 * 3. Prevents duplicate indexing on *.pages.dev preview hosts via X-Robots-Tag: noindex, nofollow
 * 4. Protects /admin*, /account*, /login* with noindex + Cache-Control: no-store
 * 5. Streaming HTMLRewriter Edge-SSR metadata, Entity JSON-LD, AND semantic HTML body injection inside `#root`
 */

interface EdgeEnv {
  ASSETS?: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
}

interface PagesMiddlewareContext {
  request: Request;
  env: EdgeEnv;
  next: () => Promise<Response>;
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

interface EdgeCategoryLinkItem {
  id: string;
  t: string;
  te: string;
  d: string;
  m: string;
  c: string;
}

interface EdgeCategoryLinksIndex {
  totalCatalogCount: number;
  featured: EdgeCategoryLinkItem[];
  byCategory: Record<string, { count: number; items: EdgeCategoryLinkItem[] }>;
}

interface IdToShardIndex {
  v: number;
  shards: string[];
  r: [number, number, number][];
  o?: Record<string, number>;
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
  au?: string | { name?: string; handle?: string; username?: string };
  pub?: string;
}

interface HtmlRewriterElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  setInnerContent(content: string, options?: { html?: boolean }): void;
  append(content: string, options?: { html?: boolean }): void;
}

interface HtmlRewriterInstance {
  on(
    selector: string,
    handlers: { element?: (el: HtmlRewriterElement) => void },
  ): HtmlRewriterInstance;
  transform(response: Response): Response;
}

declare const HTMLRewriter: new () => HtmlRewriterInstance;

interface EdgeBrand {
  siteUrl: string;
  siteName: string;
  shortName: string;
  domain: string;
  isAlternateDomain: boolean;
}

const PRIMARY_SITE_URL = 'https://bananagallery.art';
const PRIMARY_SITE_NAME = 'BananaGallery.art';

const KNOWN_EDGE_BRANDS: Record<string, { siteName: string; shortName: string; domain: string }> = {
  'bananagallery.art': { siteName: 'BananaGallery.art', shortName: 'BananaArt', domain: 'bananagallery.art' },
  'bananagallery.site': { siteName: 'BananaGallery.site', shortName: 'BananaSite', domain: 'bananagallery.site' },
  'bananagallery.cn': { siteName: 'BananaGallery.cn', shortName: 'BananaCN', domain: 'bananagallery.cn' },
  'nanobananagallery.com': { siteName: 'NanoBananaGallery.com', shortName: 'NanoBanana', domain: 'nanobananagallery.com' },
};

const BOUND_WWW_HOSTS = new Set([
  'www.bananagallery.art',
  'www.bananagallery.site',
  'www.bananagallery.cn',
  'www.nanobananagallery.com',
]);

function resolveEdgeBrand(hostname: string): EdgeBrand {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  const known = KNOWN_EDGE_BRANDS[clean];
  if (known) {
    return {
      siteUrl: PRIMARY_SITE_URL,
      siteName: PRIMARY_SITE_NAME,
      shortName: 'BananaArt',
      domain: 'bananagallery.art',
      isAlternateDomain: known.domain !== 'bananagallery.art',
    };
  }
  return {
    siteUrl: PRIMARY_SITE_URL,
    siteName: PRIMARY_SITE_NAME,
    shortName: 'BananaArt',
    domain: 'bananagallery.art',
    isAlternateDomain: false,
  };
}

const SITEMAP_ALIAS_PATHS = new Set([
  '/sitemap-images.xml',
  '/image-sitemap.xml',
  '/sitemap-index.xml',
  '/sitemap_index.xml',
]);

const REWRITABLE_FEED_PATHS = new Set([
  '/robots.txt',
  '/sitemap.xml',
  '/sitemap-core.xml',
  '/rss.xml',
  '/llms.txt',
]);

function isRewritableFeedPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return REWRITABLE_FEED_PATHS.has(lower) || /^\/sitemap-prompts-\d+\.xml$/.test(lower);
}

function isXmlSitemapPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return lower === '/sitemap.xml' || lower === '/sitemap-core.xml' || /^\/sitemap-prompts-\d+\.xml$/.test(lower);
}

const CATEGORY_MAP: Record<
  string,
  { nameZh: string; nameEn: string; descZh: string; descEn: string }
> = {
  'portraits-selfies': {
    nameZh: '人像与自拍',
    nameEn: 'Portraits & Selfies',
    descZh: '电影质感人像、胶片闪光灯、棚拍特写与情绪氛围自拍提示词。',
    descEn: 'Editorial portraits, analog flash photography, studio close-ups, and cinematic selfies.',
  },
  'product-ecommerce': {
    nameZh: '产品与电商',
    nameEn: 'Product & E-Commerce',
    descZh: '高转化商业棚拍、护肤品静物、包装样机与广告级布光提示词。',
    descEn: 'Commercial studio lighting, packaging mockups, cosmetics, and conversion-ready hero shots.',
  },
  'posters-layout': {
    nameZh: '海报与版式',
    nameEn: 'Posters & Layout',
    descZh: '瑞士国际主义网格、建筑展海报、杂志封面与精准原生图文排版。',
    descEn: 'Swiss grids, exhibition posters, magazine covers, and native text-in-image layouts.',
  },
  'illustration-art': {
    nameZh: '插画与艺术',
    nameEn: 'Illustration & Art',
    descZh: '手绘水粉绘本、扁平编辑插画、概念原画与厚涂视觉风格。',
    descEn: 'Hand-painted gouache storybooks, editorial illustration, and expressive painterly art.',
  },
  photography: {
    nameZh: '摄影风格',
    nameEn: 'Photography',
    descZh: '35mm 胶片颗粒、中画幅纪实、建筑蓝调时刻与微距静物摄影。',
    descEn: '35mm film grain, medium format documentary, architectural blue hour, and macro shots.',
  },
  'characters-ip': {
    nameZh: '角色与 IP',
    nameEn: 'Characters & IP',
    descZh: '原创角色三视图、盲盒潮玩吉祥物、游戏立绘与风格化头像。',
    descEn: 'Original character sheets, blind-box mascots, game turnarounds, and stylized avatars.',
  },
  '3d-rendering': {
    nameZh: '3D 与渲染',
    nameEn: '3D & Rendering',
    descZh: '等轴测微缩建筑、Octane/Blender PBR 材质、玻璃与粘土 3D 渲染。',
    descEn: 'Isometric architectural worlds, Octane/Blender PBR renders, clay dioramas, and glass materials.',
  },
  typography: {
    nameZh: '文字设计',
    nameEn: 'Typography Design',
    descZh: '中英文精准排版、3D 立体艺术字、品牌标识与字体样张生成。',
    descEn: 'Bilingual Chinese & English lettering, sculpted 3D typography, and brand logotypes.',
  },
  'stickers-assets': {
    nameZh: '贴纸与素材',
    nameEn: 'Stickers & Assets',
    descZh: '模切矢量贴纸套组、UI 图标、透明背景素材与品牌视觉贴片。',
    descEn: 'Die-cut sticker packs, UI icon sets, transparent assets, and reusable design kits.',
  },
  'scenes-environments': {
    nameZh: '场景与环境',
    nameEn: 'Scenes & Environments',
    descZh: '氛围建筑空间、治愈系室内设计、自然奇观与世界观背景板。',
    descEn: 'Atmospheric architecture, serene interiors, natural landscapes, and world-building environments.',
  },
  'memes-fun': {
    nameZh: '梗图与趣味',
    nameEn: 'Memes & Fun',
    descZh: '创意视觉梗图、趣味四格漫画、超现实脑洞与社交媒体爆款。',
    descEn: 'Playful visual gags, comic panels, surreal concepts, and viral social creative prompts.',
  },
  'scifi-fantasy': {
    nameZh: '科幻与奇幻',
    nameEn: 'Sci-Fi & Fantasy',
    descZh: '赛博朋克都市、轨道生态穹顶、机甲设定与史诗奇幻世界观。',
    descEn: 'Cyberpunk megacities, orbital habitats, mecha concepts, and epic fantasy worlds.',
  },
};

const CATEGORY_BY_ID: Record<number, { slug: string; nameZh: string; nameEn: string }> = {
  1: { slug: 'portraits-selfies', nameZh: '人像与自拍', nameEn: 'Portraits & Selfies' },
  2: { slug: 'product-ecommerce', nameZh: '产品与电商', nameEn: 'Product & E-Commerce' },
  3: { slug: 'posters-layout', nameZh: '海报与版式', nameEn: 'Posters & Layout' },
  4: { slug: 'illustration-art', nameZh: '插画与艺术', nameEn: 'Illustration & Art' },
  5: { slug: 'photography', nameZh: '摄影风格', nameEn: 'Photography' },
  6: { slug: 'characters-ip', nameZh: '角色与 IP', nameEn: 'Characters & IP' },
  7: { slug: '3d-rendering', nameZh: '3D 与渲染', nameEn: '3D & Rendering' },
  8: { slug: 'typography', nameZh: '文字设计', nameEn: 'Typography Design' },
  9: { slug: 'stickers-assets', nameZh: '贴纸与素材', nameEn: 'Stickers & Assets' },
  10: { slug: 'scenes-environments', nameZh: '场景与环境', nameEn: 'Scenes & Environments' },
  11: { slug: 'memes-fun', nameZh: '梗图与趣味', nameEn: 'Memes & Fun' },
  12: { slug: 'scifi-fantasy', nameZh: '科幻与奇幻', nameEn: 'Sci-Fi & Fantasy' },
};

let cachedPromptIndex: Record<string, EdgePromptRecord> | null = null;
let cachedCategoryLinks: EdgeCategoryLinksIndex | null = null;
let cachedIdToShard: IdToShardIndex | null = null;

function cleanEdgeText(str: unknown, maxLen: number): string {
  return String(str ?? '')
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeEdgeAuthor(au: CompactShardRow['au']): string {
  if (typeof au === 'string' && au.trim()) return cleanEdgeText(au, 60);
  if (au && typeof au === 'object') {
    const candidate = au.name || au.handle || au.username;
    if (typeof candidate === 'string' && candidate.trim()) return cleanEdgeText(candidate, 60);
  }
  return 'Community Creator';
}

function lookupShardNameForId(index: IdToShardIndex, id: string): string | null {
  if (index.o && typeof index.o[id] === 'number') {
    return index.shards[index.o[id]] ?? null;
  }
  const m = /^gh-(\d{5,})$/.exec(id);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isSafeInteger(num) || String(num).padStart(5, '0') !== m[1]) {
    return null;
  }
  let lo = 0;
  let hi = index.r.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const range = index.r[mid];
    if (num < range[0]) {
      hi = mid - 1;
    } else if (num > range[1]) {
      lo = mid + 1;
    } else {
      return index.shards[range[2]] ?? null;
    }
  }
  return null;
}

async function getIdToShardIndex(
  env: EdgeEnv,
  requestUrl: string,
): Promise<IdToShardIndex | null> {
  if (cachedIdToShard) return cachedIdToShard;
  if (!env.ASSETS) return null;
  try {
    const assetUrl = new URL('/data/id-to-shard.json', requestUrl);
    const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
    if (!res.ok) return null;
    cachedIdToShard = (await res.json()) as IdToShardIndex;
    return cachedIdToShard;
  } catch {
    return null;
  }
}

async function getPromptRecordFromShard(
  env: EdgeEnv,
  requestUrl: string,
  rawId: string,
  fallbackOgCard: string,
): Promise<{ record: EdgePromptRecord | null; indexLoaded: boolean }> {
  const idIndex = await getIdToShardIndex(env, requestUrl);
  if (!idIndex || !env.ASSETS) {
    return { record: null, indexLoaded: false };
  }
  const shardName = lookupShardNameForId(idIndex, rawId);
  if (!shardName) {
    return { record: null, indexLoaded: true };
  }
  try {
    const shardUrl = new URL(`/data/${shardName}`, requestUrl);
    const res = await env.ASSETS.fetch(new Request(shardUrl.toString()));
    if (!res.ok) return { record: null, indexLoaded: false };
    const rows = (await res.json()) as CompactShardRow[];
    if (!Array.isArray(rows)) return { record: null, indexLoaded: false };
    const row = rows.find((r) => r?.id === rawId);
    if (!row) return { record: null, indexLoaded: true };
    const cat = CATEGORY_BY_ID[Number(row.cat) || 1] || CATEGORY_BY_ID[1];
    const promptText = cleanEdgeText(row.p || '', 520);
    const img =
      typeof row.img === 'string' && /^https:\/\/[^\s<>"]+$/.test(row.img)
        ? row.img
        : fallbackOgCard;
    return {
      indexLoaded: true,
      record: {
        t: cleanEdgeText(row.tZh || row.tEn || promptText, 85),
        te: cleanEdgeText(row.tEn || row.tZh || promptText, 85),
        d: cleanEdgeText(promptText, 155),
        p: promptText,
        i: img,
        c: cat.slug,
        cn: cat.nameZh,
        ce: cat.nameEn,
        m: row.m || 'nano-banana-pro',
        ar: row.ar || '3:4',
        res: row.res || '2K',
        au: normalizeEdgeAuthor(row.au),
        dt: String(row.pub || '2026-12-13').slice(0, 10),
      },
    };
  } catch {
    return { record: null, indexLoaded: false };
  }
}

async function getPromptIndex(
  env: EdgeEnv,
  requestUrl: string,
): Promise<Record<string, EdgePromptRecord> | null> {
  if (cachedPromptIndex) return cachedPromptIndex;
  if (!env.ASSETS) return null;
  try {
    const assetUrl = new URL('/data/seo-prompt-index.json', requestUrl);
    const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
    if (!res.ok) return null;
    cachedPromptIndex = (await res.json()) as Record<string, EdgePromptRecord>;
    return cachedPromptIndex;
  } catch {
    return null;
  }
}

async function getCategoryLinksIndex(
  env: EdgeEnv,
  requestUrl: string,
): Promise<EdgeCategoryLinksIndex | null> {
  if (cachedCategoryLinks) return cachedCategoryLinks;
  if (!env.ASSETS) return null;
  try {
    const assetUrl = new URL('/data/seo-category-links.json', requestUrl);
    const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
    if (!res.ok) return null;
    cachedCategoryLinks = (await res.json()) as EdgeCategoryLinksIndex;
    return cachedCategoryLinks;
  } catch {
    return null;
  }
}

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function isStaticOrApiPath(pathname: string): boolean {
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/og/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/data/') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/videos/')
  ) {
    return true;
  }
  return /\.(js|css|json|webmanifest|xml|txt|svg|png|jpe?g|webp|ico|woff2?|map|mp4|webm)$/i.test(pathname);
}

function applySecurityHeaders(headers: Headers): void {
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set(
    'Content-Security-Policy-Report-Only',
    "default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https:; frame-ancestors 'self'",
  );
}

function renderSsrNav(isEn: boolean, siteName: string): string {
  return `<header style="border-bottom:1px solid #e4e4e7;padding:16px 24px;max-width:1200px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;gap:16px;font-family:system-ui,sans-serif;">
    <a href="/" style="font-weight:700;font-size:18px;color:#18181b;text-decoration:none;">${escapeHtml(siteName)}</a>
    <nav aria-label="Primary" style="display:flex;gap:18px;font-size:14px;">
      <a href="/">${isEn ? 'Explore' : '探索灵感'}</a>
      <a href="/videos">${isEn ? 'Videos' : '视频画廊'}</a>
      <a href="/3d">${isEn ? '3D Pavilion' : '3D 展馆'}</a>
      <a href="/categories">${isEn ? 'Categories' : '分类目录'}</a>
      <a href="/pricing">${isEn ? 'Pricing' : 'Pro 定价'}</a>
      <a href="/about">${isEn ? 'About' : '关于与合规'}</a>
    </nav>
  </header>`;
}

function renderCategoryListHtml(isEn: boolean, linksIndex: EdgeCategoryLinksIndex | null): string {
  const entries = Object.entries(CATEGORY_MAP)
    .map(([slug, meta]) => {
      const count = linksIndex?.byCategory?.[slug]?.count;
      const countText = count ? ` (${count.toLocaleString()})` : '';
      return `<li><a href="/category/${escapeHtml(slug)}">${escapeHtml(isEn ? meta.nameEn : meta.nameZh)}${escapeHtml(countText)}</a> — ${escapeHtml(isEn ? meta.descEn : meta.descZh)}</li>`;
    })
    .join('');
  return `<section aria-label="Categories"><h2>${isEn ? '12 Curated Nano Banana Prompt Categories' : '12 大 Nano Banana 提示词分类'}</h2><ul>${entries}</ul></section>`;
}

function renderPromptLinksListHtml(items: EdgeCategoryLinkItem[], isEn: boolean, heading: string): string {
  if (!items || items.length === 0) return '';
  const lis = items
    .map((item) => {
      const title = isEn ? item.te || item.t : item.t || item.te;
      return `<li><article><h3><a href="/prompt/${escapeHtml(encodeURIComponent(item.id))}">${escapeHtml(title)}</a></h3><p>${escapeHtml(item.d)} (${escapeHtml(item.m)})</p></article></li>`;
    })
    .join('');
  return `<section><h2>${escapeHtml(heading)}</h2><ul>${lis}</ul></section>`;
}

function renderSsrShell(innerHtml: string, isEn: boolean, siteName: string): string {
  return `${renderSsrNav(isEn, siteName)}<main style="max-width:1200px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;line-height:1.65;color:#18181b;">${innerHtml}</main><footer style="max-width:1200px;margin:24px auto;padding:16px 24px;border-top:1px solid #e4e4e7;font-size:13px;color:#71717a;"><a href="/rss.xml">RSS Feed</a> · <a href="/sitemap.xml">XML Sitemap</a> · <a href="/llms.txt">llms.txt</a> · <a href="/pricing">${isEn ? 'Pricing' : '定价'}</a> · <a href="/about">${isEn ? 'About & Provenance' : '关于与合规'}</a> · <a href="/terms">${isEn ? 'Terms' : '服务条款'}</a> · <a href="/privacy">${isEn ? 'Privacy' : '隐私政策'}</a> · <a href="/aup">${isEn ? 'Acceptable Use' : '可接受使用政策'}</a> · <a href="mailto:support@bananagallery.art">support@bananagallery.art</a></footer>`;
}

function buildBaseJsonLd(brand: EdgeBrand, totalCountLabel: string): Record<string, unknown> {
  const { siteUrl, siteName } = brand;
  const catEntries = Object.entries(CATEGORY_MAP).map(([slug, meta], idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    name: `${meta.nameEn} / ${meta.nameZh}`,
    url: `${siteUrl}/category/${slug}`,
  }));

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: siteName,
        alternateName: 'NanoBanana Gallery',
        url: `${siteUrl}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${siteUrl}/favicon.svg`,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: siteName,
        alternateName: 'Nano Banana 图文生图灵感库',
        publisher: { '@id': `${siteUrl}/#organization` },
        description: `Curated gallery of ${totalCountLabel} Nano Banana 3, Pro & 2.1 image generation prompts with bilingual search and prompt anatomy breakdown.`,
        inLanguage: ['zh-CN', 'en'],
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${siteUrl}/#app`,
        name: `${siteName} — Nano Banana Prompt Gallery`,
        url: `${siteUrl}/`,
        applicationCategory: 'DesignApplication',
        operatingSystem: 'All',
        inLanguage: ['zh-CN', 'en'],
        description: `Browse, search, dissect, and one-click copy ${totalCountLabel} Nano Banana 3, Pro, and 2.1 text-to-image prompts across 12 creative categories.`,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        featureList: [
          `${totalCountLabel} curated Nano Banana 3, Pro & 2.1 image prompts`,
          '12 creative categories from portraits and e-commerce to 3D rendering and typography',
          'Bilingual Chinese & English full-text search and multi-facet filters',
          'Interactive prompt anatomy syntax breakdown and one-click copy',
          'Automated 4-hour open-source sync across 23 repositories and C2PA provenance metadata',
        ],
      },
      {
        '@type': 'Dataset',
        '@id': `${siteUrl}/#dataset`,
        name: `${siteName} Open-Source Nano Banana Prompt Dataset`,
        description: `Deduplicated bilingual catalog of ${totalCountLabel} Nano Banana 3, Pro, and 2.1 text-to-image prompts across 12 creative categories, aggregated from 23 open-source repositories.`,
        url: `${siteUrl}/`,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        variableMeasured: [
          'promptText',
          'model',
          'aspectRatio',
          'resolution',
          'category',
          'qualityScore',
        ],
        isAccessibleForFree: true,
        inLanguage: ['zh-CN', 'en'],
        creator: { '@id': `${siteUrl}/#organization` },
        distribution: [
          {
            '@type': 'DataDownload',
            encodingFormat: 'application/json',
            contentUrl: `${siteUrl}/data/catalog-manifest.json`,
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${siteUrl}/#categories`,
        name: 'Nano Banana Prompt Categories',
        numberOfItems: 12,
        itemListElement: catEntries,
      },
      {
        '@type': 'FAQPage',
        '@id': `${siteUrl}/#faq`,
        mainEntity: [
          {
            '@type': 'Question',
            name: `${siteName} 是什么网站？提供哪些 Nano Banana 提示词？`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${siteName} 是面向全球创作者的免费中英双语 AI 视觉提示词灵感库，目前已去重收录 ${totalCountLabel} 条 Nano Banana 3、Nano Banana Pro 与 Nano Banana 2.1 高清实测图例与原始 Prompt，覆盖人像、电商产品、海报版式、3D 渲染、字体设计等 12 大创作分类。`,
            },
          },
          {
            '@type': 'Question',
            name: '如何高效检索、拆解并复用这里的提示词？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '支持中英文全文搜索、按模型代际/画幅比例/分辨率筛选，以及个人本地收藏夹。点击任意作品卡片即可打开高清灯箱，查看主体、场景、风格、镜头、光照与文字的提示词结构拆解，并一键复制完整 Prompt。',
            },
          },
          {
            '@type': 'Question',
            name: '图库内容多久更新一次？如何保障数据质量与版权合规？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '我们的开源自动化同步流水线每 4 小时同步 23 大开源提示词仓库，经过 pHash 与 64-bit SimHash 双层去重及双语安全过滤后入库；每条作品均保留原始作者署名、出处链接与 C2PA 内容凭证标识，并提供 24 小时版权下架通道。',
            },
          },
        ],
      },
    ],
  };
}

interface ResolvedSeo {
  langAttr: string;
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType: 'website' | 'article';
  ogImage: string;
  ogLocale: string;
  ogLocaleAlt: string;
  jsonLd: Record<string, unknown> | null;
  ssrBodyHtml: string;
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const hostname = url.hostname.toLowerCase();
  const brand = resolveEdgeBrand(hostname);
  const SITE_URL = brand.siteUrl;
  const SITE_NAME = brand.siteName;

  // 1. Canonical 301 redirect: www.<domain> -> apex domain across all bound custom domains
  if (BOUND_WWW_HOSTS.has(hostname)) {
    const apexHost = hostname.slice(4);
    const target = `https://${apexHost}${url.pathname}${url.search}`;
    return Response.redirect(target, 301);
  }

  // 2. Canonical 301 redirect for common sitemap alias probes (prevent 200 HTML fallback)
  if (SITEMAP_ALIAS_PATHS.has(url.pathname.toLowerCase())) {
    return Response.redirect(`${SITE_URL}/sitemap.xml`, 301);
  }

  const isPreviewHost = hostname.endsWith('.pages.dev');
  const isAdminPath = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
  const isPrivateAuthPath =
    isAdminPath ||
    url.pathname === '/account' ||
    url.pathname.startsWith('/account/') ||
    url.pathname === '/login' ||
    url.pathname.startsWith('/login/');

  // Fast-path static assets & API routes
  if (isStaticOrApiPath(url.pathname)) {
    const res = await context.next();
    const headers = new Headers(res.headers);
    const isSitemap = isXmlSitemapPath(url.pathname);
    if (isSitemap) {
      headers.set('Content-Type', 'application/xml; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.delete('Content-Security-Policy-Report-Only');
      headers.delete('Permissions-Policy');
    } else {
      applySecurityHeaders(headers);
    }
    if (
      url.pathname === '/data/catalog-manifest.json' ||
      url.pathname === '/data/catalog-audit-report.json' ||
      url.pathname === '/sw.js' ||
      url.pathname === '/registerSW.js'
    ) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    if (isPreviewHost) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }

    // Rewrite Web App Manifest per custom domain so home-screen installs carry the active brand name
    if (url.pathname.toLowerCase() === '/manifest.webmanifest' && res.ok) {
      headers.set('Content-Type', 'application/manifest+json; charset=utf-8');
      headers.set('Vary', 'Host');
      if (brand.isAlternateDomain) {
        const text = await res.text();
        const rewritten = text
          .replace(/BananaGallery\.art/g, SITE_NAME)
          .replace(/"short_name"\s*:\s*"[^"]*"/g, `"short_name":"${brand.shortName}"`);
        headers.delete('content-length');
        return new Response(rewritten, { status: res.status, statusText: res.statusText, headers });
      }
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }

    // Canonical feeds always stay on https://bananagallery.art even if a mirror host is requested.

    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';

  // Only transform HTML pages
  if (!contentType.includes('text/html')) {
    return response;
  }

  const headers = new Headers(response.headers);
  applySecurityHeaders(headers);

  if (isPreviewHost || isPrivateAuthPath) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (isPrivateAuthPath) {
    headers.set('Cache-Control', 'no-store');
  } else {
    headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
    headers.set('Vary', 'Accept-Language, Host');
  }

  const isEn = url.searchParams.get('lang') === 'en';
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const linksIndex = await getCategoryLinksIndex(context.env, context.request.url);
  const totalCountLabel = (linksIndex?.totalCatalogCount || 80160).toLocaleString();
  let seo: ResolvedSeo | null = null;
  let responseStatusOverride: number | null = null;

  if (isAdminPath) {
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn ? `Admin Console — ${SITE_NAME}` : `管理后台 — ${SITE_NAME}`,
      description: `Internal operations console for ${SITE_NAME}.`,
      canonical: `${SITE_URL}/admin`,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      jsonLd: null,
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? 'Admin Console' : '管理后台'}</h1><p>Restricted operations console.</p>`,
        isEn,
        SITE_NAME,
      ),
    };
  } else if (pathname.startsWith('/prompt/')) {
    const rawId = decodeURIComponent(pathname.slice('/prompt/'.length).split('/')[0] || '');
    const index = await getPromptIndex(context.env, context.request.url);
    const promptUrl = `${SITE_URL}/prompt/${encodeURIComponent(rawId)}`;
    const fallbackOgCard = `${SITE_URL}/og/p/${encodeURIComponent(rawId)}.svg`;
    let rec: EdgePromptRecord | null = rawId ? index?.[rawId] ?? null : null;
    let confirmedMissing = !rawId;
    if (!rec && rawId) {
      const shardLookup = await getPromptRecordFromShard(
        context.env,
        context.request.url,
        rawId,
        fallbackOgCard,
      );
      rec = shardLookup.record;
      confirmedMissing = shardLookup.indexLoaded && !rec;
    }

    if (rec) {
      const titleCore = isEn ? rec.te || rec.t : rec.t || rec.te;
      const catName = isEn ? rec.ce : rec.cn;
      const fullPrompt = rec.p || rec.d;
      const hasDistinctArtwork =
        Boolean(rec.i) &&
        rec.i.startsWith('https://') &&
        !rec.i.endsWith('/og-cover.jpg');
      const ogImage = hasDistinctArtwork
        ? rec.i.replace(/^https:\/\/bananagallery\.art(?=\/)/i, SITE_URL)
        : fallbackOgCard;
      const relatedItems = (linksIndex?.byCategory?.[rec.c]?.items || [])
        .filter((it) => it.id !== rawId)
        .slice(0, 12);

      const ssrBodyHtml = renderSsrShell(
        `<nav aria-label="Breadcrumb"><a href="/">${escapeHtml(SITE_NAME)}</a> / <a href="/categories">${isEn ? 'Categories' : '分类目录'}</a> / <a href="/category/${escapeHtml(rec.c)}">${escapeHtml(catName)}</a> / <span>${escapeHtml(titleCore)}</span></nav>
        <h1>${escapeHtml(titleCore)}</h1>
        <figure>
          <img src="${escapeHtml(ogImage)}" alt="${escapeHtml(titleCore)}" loading="eager" />
        </figure>
        <p>${isEn ? `Curated Nano Banana AI image generation prompt template on ${escapeHtml(SITE_NAME)} with structured parameters, model provenance, and one-click copy.` : `收录于 ${escapeHtml(SITE_NAME)} 的 Nano Banana 文生图提示词模板，提供完整原文、模型参数与结构拆解。`}</p>
        <section>
          <h2>${isEn ? 'Full Prompt Text' : '完整原始提示词 Prompt'}</h2>
          <blockquote><pre style="white-space:pre-wrap;background:#f4f4f5;padding:16px;border-radius:10px;">${escapeHtml(fullPrompt)}</pre></blockquote>
          <dl>
            <dt>ID</dt><dd>${escapeHtml(rawId)}</dd>
            <dt>${isEn ? 'Model' : '模型版本'}</dt><dd>${escapeHtml(rec.m)}</dd>
            <dt>${isEn ? 'Category' : '创作分类'}</dt><dd><a href="/category/${escapeHtml(rec.c)}">${escapeHtml(catName)}</a></dd>
            <dt>${isEn ? 'Aspect Ratio & Resolution' : '画幅比例与分辨率'}</dt><dd>${escapeHtml(rec.ar || '3:4')} · ${escapeHtml(rec.res || '4K')}</dd>
            <dt>${isEn ? 'Creator Attribution' : '作者署名'}</dt><dd>${escapeHtml(rec.au || 'Community Creator')}</dd>
            <dt>${isEn ? 'Published' : '收录日期'}</dt><dd>${escapeHtml(rec.dt)}</dd>
          </dl>
        </section>
        <section>
          <h2>${isEn ? 'How to Use This Prompt' : '如何复用此提示词'}</h2>
          <ol>
            <li>${isEn ? 'Copy the complete prompt above with one click.' : '点击页面中的一键复制按钮获取完整提示词。'}</li>
            <li>${isEn ? `Paste into ${rec.m} or Gemini Image Generation and select ${rec.ar || '3:4'} aspect ratio.` : `粘贴至 ${rec.m} 或 Gemini 文生图工具，并设置 ${rec.ar || '3:4'} 画幅比例。`}</li>
            <li>${isEn ? 'Adjust the subject, lighting, or typography segments highlighted in Prompt Anatomy.' : '根据提示词结构拆解微调主体、光线或文字排版参数。'}</li>
          </ol>
        </section>
        ${renderPromptLinksListHtml(relatedItems, isEn, isEn ? `More ${catName} Prompts` : `更多「${catName}」精选提示词`)}`,
        isEn,
        SITE_NAME,
      );

      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: `${titleCore} | ${SITE_NAME}`,
        description: rec.d || `${titleCore} — Nano Banana prompt template on ${SITE_NAME}.`,
        canonical: promptUrl,
        robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
        ogType: 'article',
        ogImage,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        ssrBodyHtml,
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CreativeWork',
              '@id': `${promptUrl}#prompt`,
              name: titleCore,
              headline: titleCore,
              text: fullPrompt,
              description: rec.d,
              url: promptUrl,
              image: ogImage,
              datePublished: rec.dt,
              inLanguage: isEn ? 'en' : 'zh-CN',
              author: { '@type': 'Person', name: rec.au || 'Community Creator' },
              isPartOf: { '@id': `${SITE_URL}/#website` },
              keywords: `${rec.m}, ${catName}, Nano Banana prompt`,
            },
            {
              '@type': 'ImageObject',
              '@id': `${promptUrl}#image`,
              name: titleCore,
              description: rec.d || titleCore,
              contentUrl: ogImage,
              url: ogImage,
              datePublished: rec.dt,
              inLanguage: isEn ? 'en' : 'zh-CN',
              keywords: `${rec.m}, ${catName}, Nano Banana prompt`,
            },
            {
              '@type': 'HowTo',
              '@id': `${promptUrl}#howto`,
              name: isEn ? `How to generate "${titleCore}" with ${rec.m}` : `如何使用 ${rec.m} 生成「${titleCore}」`,
              step: [
                {
                  '@type': 'HowToStep',
                  position: 1,
                  name: isEn ? 'Copy prompt text' : '复制完整提示词',
                  text: fullPrompt,
                },
                {
                  '@type': 'HowToStep',
                  position: 2,
                  name: isEn ? 'Configure model & aspect ratio' : '设置模型与画幅参数',
                  text: `Model: ${rec.m}, Aspect Ratio: ${rec.ar || '3:4'}, Resolution: ${rec.res || '4K'}.`,
                },
              ],
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: catName, item: `${SITE_URL}/category/${rec.c}` },
                { '@type': 'ListItem', position: 3, name: titleCore, item: promptUrl },
              ],
            },
          ],
        },
      };
    } else if (confirmedMissing) {
      responseStatusOverride = 404;
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      headers.set('Cache-Control', 'no-store');
      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: isEn ? `Prompt Not Found (404) | ${SITE_NAME}` : `未找到该提示词 (404) | ${SITE_NAME}`,
        description: isEn
          ? `The requested Nano Banana prompt (${rawId}) could not be found on ${SITE_NAME}.`
          : `在 ${SITE_NAME} 中未找到编号为 ${rawId} 的提示词页面。`,
        canonical: promptUrl,
        robots: 'noindex, nofollow',
        ogType: 'website',
        ogImage: `${SITE_URL}/og-cover.jpg`,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        ssrBodyHtml: renderSsrShell(
          `<h1>${isEn ? '404 — Prompt Not Found' : '404 — 未找到该提示词'}</h1>
          <p>${isEn ? `Prompt "${escapeHtml(rawId)}" does not exist or has been removed from ${escapeHtml(SITE_NAME)}.` : `提示词「${escapeHtml(rawId)}」不存在或已从 ${escapeHtml(SITE_NAME)} 移除。`}</p>
          <p><a href="/">${isEn ? 'Return to Explore Gallery' : '返回首页探索灵感库'}</a></p>`,
          isEn,
          SITE_NAME,
        ),
        jsonLd: null,
      };
    } else {
      const featured = (linksIndex?.featured || []).slice(0, 12);
      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: `Prompt ${rawId} | ${SITE_NAME}`,
        description: `View reusable Nano Banana AI image prompt ${rawId} with anatomy breakdown and one-click copy on ${SITE_NAME}.`,
        canonical: promptUrl,
        robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
        ogType: 'article',
        ogImage: fallbackOgCard,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        ssrBodyHtml: renderSsrShell(
          `<h1>Nano Banana Prompt ${escapeHtml(rawId)}</h1>
          <p>${isEn ? `Explore prompt ${escapeHtml(rawId)} inside the ${totalCountLabel}-item ${escapeHtml(SITE_NAME)} archive with syntax anatomy and one-click copy.` : `在 ${escapeHtml(SITE_NAME)} ${totalCountLabel} 条 Nano Banana 提示词档案库中查看 ${escapeHtml(rawId)} 及其结构拆解。`}</p>
          ${renderPromptLinksListHtml(featured, isEn, isEn ? 'Featured Prompts' : '精选提示词推荐')}
          ${renderCategoryListHtml(isEn, linksIndex)}`,
          isEn,
          SITE_NAME,
        ),
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CreativeWork',
              '@id': `${promptUrl}#prompt`,
              name: `Nano Banana Prompt ${rawId}`,
              url: promptUrl,
              image: fallbackOgCard,
              isPartOf: { '@id': `${SITE_URL}/#website` },
            },
          ],
        },
      };
    }
  } else if (pathname.startsWith('/category/')) {
    const slug = pathname.slice('/category/'.length).split('/')[0] || '';
    const cat = CATEGORY_MAP[slug];
    if (cat) {
      const catName = isEn ? cat.nameEn : cat.nameZh;
      const catDesc = isEn ? cat.descEn : cat.descZh;
      const catUrl = `${SITE_URL}/category/${slug}`;
      const catItems = linksIndex?.byCategory?.[slug]?.items || linksIndex?.featured || [];
      const catCount = linksIndex?.byCategory?.[slug]?.count || 2000;

      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: isEn
          ? `${catName} Nano Banana Prompts — ${SITE_NAME}`
          : `${catName} Nano Banana 提示词库 — ${SITE_NAME}`,
        description: isEn
          ? `Explore ${catCount.toLocaleString()} curated ${catName} prompts for Nano Banana 3 & Pro: ${catDesc} One-click copy & prompt anatomy.`
          : `浏览 ${catCount.toLocaleString()} 条精选${catName} Nano Banana 3 / Pro 文生图案例与原始提示词：${catDesc}支持筛选与一键复制。`,
        canonical: catUrl,
        robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
        ogType: 'website',
        ogImage: `${SITE_URL}/og-cover.jpg`,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        ssrBodyHtml: renderSsrShell(
          `<nav aria-label="Breadcrumb"><a href="/">${escapeHtml(SITE_NAME)}</a> / <a href="/categories">${isEn ? 'Categories' : '分类目录'}</a> / <span>${escapeHtml(catName)}</span></nav>
          <h1>${escapeHtml(catName)} — ${isEn ? `${catCount.toLocaleString()} Nano Banana Prompts` : `${catCount.toLocaleString()} 条 Nano Banana 提示词`}</h1>
          <p>${escapeHtml(catDesc)}</p>
          ${renderPromptLinksListHtml(catItems, isEn, isEn ? `Top ${catName} Prompt Templates` : `精选「${catName}」提示词模板`)}
          ${renderCategoryListHtml(isEn, linksIndex)}`,
          isEn,
          SITE_NAME,
        ),
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              name: `${catName} — ${SITE_NAME}`,
              description: catDesc,
              url: catUrl,
              inLanguage: isEn ? 'en' : 'zh-CN',
              isPartOf: { '@id': `${SITE_URL}/#website` },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: isEn ? 'Categories' : '分类目录', item: `${SITE_URL}/categories` },
                { '@type': 'ListItem', position: 3, name: catName, item: catUrl },
              ],
            },
          ],
        },
      };
    } else {
      responseStatusOverride = 404;
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      headers.set('Cache-Control', 'no-store');
      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: isEn ? `Category Not Found (404) | ${SITE_NAME}` : `未找到该分类 (404) | ${SITE_NAME}`,
        description: isEn
          ? `The requested category could not be found on ${SITE_NAME}.`
          : `在 ${SITE_NAME} 中未找到该分类页面。`,
        canonical: `${SITE_URL}${pathname}`,
        robots: 'noindex, nofollow',
        ogType: 'website',
        ogImage: `${SITE_URL}/og-cover.jpg`,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        ssrBodyHtml: renderSsrShell(
          `<h1>${isEn ? '404 — Category Not Found' : '404 — 未找到该分类'}</h1>
          <p><a href="/categories">${isEn ? 'Browse All 12 Categories' : '浏览全部 12 大分类'}</a></p>`,
          isEn,
          SITE_NAME,
        ),
        jsonLd: null,
      };
    }
  } else if (pathname === '/videos' || pathname === '/videos/') {
    const urlStr = `${SITE_URL}/videos`;
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn ? `Video Gallery & Video Prompts — ${SITE_NAME}` : `视频画廊与视频提示词 — ${SITE_NAME}`,
      description: isEn
        ? `Browse ${SITE_NAME} owner videos and public AI-video prompt records with source attribution. External players appear only when a video URL is present.`
        : `浏览 ${SITE_NAME} 自制视频与公开 AI 视频提示词记录。外部条目保留来源署名，仅在提供视频地址时内嵌播放。`,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-video-preview:-1',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `${escapeHtml(SITE_NAME)} Video Gallery` : `${escapeHtml(SITE_NAME)} 视频画廊`}</h1>
        <p>${isEn ? 'Owner videos with exact generation prompts, plus public AI-video records with source links. Third-party files are not rehosted.' : '自制视频附完整生成提示词；外部公开记录保留来源链接。第三方视频文件不会被转存。'}</p>
        <p><a href="/videos">${isEn ? 'Open the video gallery' : '打开视频画廊'}</a></p>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: isEn ? `Video Gallery — ${SITE_NAME}` : `视频画廊 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/3d') {
    const urlStr = `${SITE_URL}/3d`;
    const featured = (linksIndex?.featured || []).slice(0, 12);
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `3D Architectural Pavilion — ${SITE_NAME}`
        : `3D 建筑空间展馆 — ${SITE_NAME}`,
      description: isEn
        ? `Step inside the interactive Three.js 3D Architectural Pavilion on ${SITE_NAME} with Rotunda, Helix, and Atelier spaces, rotating themes every 2 minutes, and direct prompt inspection.`
        : `步入 ${SITE_NAME} 实时 Three.js 3D 建筑空间展馆：穹顶回廊、双螺旋星环与全景导演剖析台三大沉浸场景，每 2 分钟轮换精选画作并直达提示词拆解。`,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: `${SITE_URL}/images/case_3d_pavilion_1796776314233.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `${escapeHtml(SITE_NAME)} 3D Architectural Pavilion` : `${escapeHtml(SITE_NAME)} 3D 建筑空间展馆`}</h1>
        <p>${isEn ? 'Interactive WebGL/Three.js architectural museum showcasing Nano Banana 3 & Pro flagship works across Rotunda, Helix, and Atelier exhibition spaces with 2-minute curated theme rotation.' : '基于 Three.js 实时 PBR 渲染的建筑空间展馆，支持穹顶回廊、双螺旋星环与导演剖析台三大展厅、三套影棚布光及每 2 分钟展品轮换。'}</p>
        ${renderPromptLinksListHtml(featured, isEn, isEn ? 'Featured Pavilion Artworks' : '展馆当前重点展品')}`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: isEn ? `3D Architectural Pavilion — ${SITE_NAME}` : `3D 建筑空间展馆 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/pricing') {
    const urlStr = `${SITE_URL}/pricing`;
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `Pricing & Pro Plans — ${SITE_NAME}`
        : `定价与 Pro 会员方案 — ${SITE_NAME}`,
      description: isEn
        ? `Compare Free, Pro ($8/mo), and Studio ($24/mo) plans on ${SITE_NAME}: unlimited cloud bookmarks, batch CSV/JSON prompt exports, full ${totalCountLabel} prompt search, and API access.`
        : `对比 ${SITE_NAME} Free 免费版、Pro（$8/月）与 Studio（$24/月）方案：跨设备云端收藏夹、CSV/JSON 批量导出、全库深度检索与 API 额度。`,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `Pricing & Pro Membership — ${escapeHtml(SITE_NAME)}` : `定价与 Pro 会员方案 — ${escapeHtml(SITE_NAME)}`}</h1>
        <p>${isEn ? `Browse and copy all ${totalCountLabel} Nano Banana prompts free forever. Upgrade to Pro or Studio for cloud bookmark collections, batch CSV/JSON export, and API access.` : `免费浏览与复制全站 ${totalCountLabel} 条 Nano Banana 提示词；升级 Pro 或 Studio 解锁跨设备云端收藏夹、CSV/JSON 批量导出与 API 调用。`}</p>
        <section>
          <h2>Free — $0</h2><p>Full browsing across ${totalCountLabel} prompts, bilingual search, prompt anatomy, local bookmarks (up to 50), weekly newsletter.</p>
          <h2>Pro — $8/month ($72/year)</h2><p>Unlimited cloud bookmarks & custom folders, batch CSV/JSON export with UTF-8 BOM, advanced multi-facet filter presets, and 1,000/month read-only JSON API quota. Checkout via Creem.</p>
          <h2>Studio — $24/month ($216/year)</h2><p>Everything in Pro plus 5 team seats, 10,000/month Read-Only JSON API requests, and commercial curation workflow exports.</p>
          <h2>Curated Prompt Pack — $15 one-time</h2><p>Top 500 Commercial Studio, Sci-Fi & Cinematic Prompts with instant JSON/CSV download unlock.</p>
          <p>${isEn ? 'Customer support' : '客户支持'}: <a href="mailto:support@bananagallery.art">support@bananagallery.art</a></p>
        </section>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: isEn ? `Pricing & Pro Plans — ${SITE_NAME}` : `定价与 Pro 会员 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/login' || pathname === '/account') {
    const isAccount = pathname === '/account';
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isAccount
        ? isEn
          ? `Member Account & Cloud Bookmarks — ${SITE_NAME}`
          : `会员中心与云端收藏 — ${SITE_NAME}`
        : isEn
          ? `Sign In with Magic Link — ${SITE_NAME}`
          : `无密码邮箱登录 — ${SITE_NAME}`,
      description: `Manage your ${SITE_NAME} membership, cloud bookmarks, and prompt exports.`,
      canonical: `${SITE_URL}${pathname}`,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isAccount ? (isEn ? 'Member Account' : '会员中心') : isEn ? 'Passwordless Email Sign In' : '无密码邮箱登录'}</h1><p>${escapeHtml(SITE_NAME)}</p>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: null,
    };
  } else if (pathname === '/categories') {
    const urlStr = `${SITE_URL}/categories`;
    const featured = (linksIndex?.featured || []).slice(0, 16);
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `12 Nano Banana Prompt Categories — ${SITE_NAME}`
        : `12 大类 Nano Banana 提示词目录 — ${SITE_NAME}`,
      description: isEn
        ? `Browse ${totalCountLabel} curated Nano Banana 3 & Pro AI image prompts across 12 disciplines from portraits and e-commerce to 3D renders and typography.`
        : `按人像自拍、产品电商、海报版式、3D 渲染、文字设计等 12 大创作分类浏览 ${totalCountLabel} 条 Nano Banana 提示词与实测图例。`,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `12 Nano Banana Prompt Categories (${totalCountLabel} Prompts)` : `12 大类 Nano Banana 提示词目录（共 ${totalCountLabel} 条）`}</h1>
        ${renderCategoryListHtml(isEn, linksIndex)}
        ${renderPromptLinksListHtml(featured, isEn, isEn ? 'Featured Prompts Across Categories' : '跨分类精选提示词')}`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: isEn ? `12 Prompt Categories — ${SITE_NAME}` : `12 大类提示词目录 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/terms' || pathname === '/privacy' || pathname === '/aup') {
    const legalMeta = {
      '/terms': {
        titleEn: `Terms of Service — ${SITE_NAME}`,
        titleZh: `服务条款 — ${SITE_NAME}`,
        descEn: `Terms of Service for ${SITE_NAME}: service description, digital goods and subscriptions, refund policy, intellectual property, and contact at support@bananagallery.art.`,
        descZh: `${SITE_NAME} 服务条款：服务说明、数字商品与订阅、退款政策、知识产权，以及联系邮箱 support@bananagallery.art。`,
        h1En: 'Terms of Service',
        h1Zh: '服务条款',
      },
      '/privacy': {
        titleEn: `Privacy Policy — ${SITE_NAME}`,
        titleZh: `隐私政策 — ${SITE_NAME}`,
        descEn: `Privacy Policy for ${SITE_NAME}: Magic Link authentication, Cloudflare D1 storage, Creem as Merchant of Record, cookies and analytics, and data deletion at support@bananagallery.art.`,
        descZh: `${SITE_NAME} 隐私政策：Magic Link 登录、Cloudflare D1 存储、Creem 作为 Merchant of Record 处理支付、Cookie 与分析，以及通过 support@bananagallery.art 删除数据。`,
        h1En: 'Privacy Policy',
        h1Zh: '隐私政策',
      },
      '/aup': {
        titleEn: `Acceptable Use Policy — ${SITE_NAME}`,
        titleZh: `可接受使用政策 — ${SITE_NAME}`,
        descEn: `Acceptable Use Policy for ${SITE_NAME}: zero-tolerance prohibition on NSFW, sexually explicit, suggestive adult, illegal, and copyright-infringing content. Takedown contact: support@bananagallery.art.`,
        descZh: `${SITE_NAME} 可接受使用政策：零容忍禁止 NSFW、性明示、暗示性成人、违法与侵权内容。下架联系邮箱：support@bananagallery.art。`,
        h1En: 'Acceptable Use Policy',
        h1Zh: '可接受使用政策',
      },
    }[pathname]!;
    const urlStr = `${SITE_URL}${pathname}`;
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn ? legalMeta.titleEn : legalMeta.titleZh,
      description: isEn ? legalMeta.descEn : legalMeta.descZh,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? legalMeta.h1En : legalMeta.h1Zh}</h1>
        <p>${escapeHtml(isEn ? legalMeta.descEn : legalMeta.descZh)}</p>
        ${pathname === '/terms' ? `<p>${isEn ? 'Prohibited: NSFW, pornographic, sexually explicit, or sexually suggestive content, illegal content, and any content that exploits minors.' : '禁止：NSFW、色情、性明示或性暗示内容、违法内容，以及任何剥削未成年人的内容。'}</p>` : ''}
        <p><a href="mailto:support@bananagallery.art">support@bananagallery.art</a></p>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: isEn ? legalMeta.titleEn : legalMeta.titleZh,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/about') {
    const urlStr = `${SITE_URL}/about`;
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `About, Provenance & Takedown — ${SITE_NAME}`
        : `关于、数据溯源与版权合规 — ${SITE_NAME}`,
      description: isEn
        ? `Learn about ${SITE_NAME} open-source curation across 23 repositories, dual-layer deduplication, C2PA provenance, and 24-hour takedown policy.`
        : `了解 ${SITE_NAME} 的 23 大开源提示词信源、pHash/SimHash 双层去重标准、C2PA 凭证标注与 24 小时版权下架通道。`,
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `About ${escapeHtml(SITE_NAME)}, Provenance & Takedown` : `关于 ${escapeHtml(SITE_NAME)}、数据溯源与版权合规`}</h1>
        <p>${isEn ? `${escapeHtml(SITE_NAME)} indexes ${totalCountLabel} deduplicated Nano Banana 3, Pro, and 2.1 AI image prompts aggregated every 4 hours from 23 public open-source repositories with C2PA provenance markers and a 24-hour creator takedown SLA.` : `${escapeHtml(SITE_NAME)} 每 4 小时从 23 个公开开源仓库采集并经 pHash + 64-bit SimHash 双层去重收录 ${totalCountLabel} 条 Nano Banana 提示词，完整保留作者署名、C2PA 标识与 24 小时下架通道。`}</p>
        ${renderCategoryListHtml(isEn, linksIndex)}`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: isEn ? `About — ${SITE_NAME}` : `关于与版权合规 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (pathname === '/') {
    // Homepage '/' (ALWAYS inject rich Edge-SSR body for both zh and en crawlers!)
    const featured = (linksIndex?.featured || []).slice(0, 20);
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `${SITE_NAME} — ${totalCountLabel} Nano Banana Image Prompts`
        : `${SITE_NAME} — ${totalCountLabel} 条 Nano Banana 提示词灵感库`,
      description: isEn
        ? `Explore ${totalCountLabel} curated Nano Banana 3, Pro & 2.1 AI image prompts across 12 categories with bilingual search, prompt anatomy breakdown, and one-click copy.`
        : `${SITE_NAME} 聚合 ${totalCountLabel} 条 Nano Banana 3 / Pro / 2.1 高清文生图案例与原始提示词，覆盖人像、电商、海报、3D、字体等 12 大类，支持中英文检索与一键复制。`,
      canonical: `${SITE_URL}/`,
      robots: isPreviewHost
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? `${escapeHtml(SITE_NAME)} — ${totalCountLabel} Curated Nano Banana 3 & Pro Image Prompts` : `${escapeHtml(SITE_NAME)} — ${totalCountLabel} 条 Nano Banana 3 / Pro 图文提示词灵感库`}</h1>
        <p>${isEn ? `Discover reusable Nano Banana 3, Nano Banana Pro, and Nano Banana 2.1 text-to-image prompts across 12 creative disciplines with bilingual Chinese & English search, syntax anatomy breakdown, interactive 3D Architectural Pavilion, and one-click copy.` : `聚合 23 大开源提示词仓库，每 4 小时自动去重收录 ${totalCountLabel} 条 Nano Banana 3 / Pro / 2.1 高清实测案例与原始提示词，支持中英文检索、语法拆解、3D 建筑展馆与一键复制。`}</p>
        ${renderPromptLinksListHtml(featured, isEn, isEn ? 'Featured Curated Nano Banana Prompts' : '精选 Nano Banana 旗舰提示词案例')}
        ${renderCategoryListHtml(isEn, linksIndex)}
        <p>${isEn ? 'BananaGallery is an independent prompt archive and is not affiliated with Google or any model provider. Support: ' : 'BananaGallery 是独立的提示词档案站，与 Google 及任何模型提供方无隶属关系。客户支持：'}<a href="mailto:support@bananagallery.art">support@bananagallery.art</a></p>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: null,
    };
  } else {
    responseStatusOverride = 404;
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'no-store');
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn ? `Page Not Found (404) | ${SITE_NAME}` : `页面不存在 (404) | ${SITE_NAME}`,
      description: isEn
        ? `The requested page could not be found on ${SITE_NAME}.`
        : `您访问的页面不存在于 ${SITE_NAME}。`,
      canonical: `${SITE_URL}${pathname}`,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      ssrBodyHtml: renderSsrShell(
        `<h1>${isEn ? '404 — Page Not Found' : '404 — 页面不存在'}</h1>
        <p><a href="/">${isEn ? 'Return to Explore Gallery' : '返回首页探索灵感库'}</a></p>`,
        isEn,
        SITE_NAME,
      ),
      jsonLd: null,
    };
  }

  const baseResponse = new Response(response.body, {
    status: responseStatusOverride ?? response.status,
    statusText: responseStatusOverride === 404 ? 'Not Found' : response.statusText,
    headers,
  });

  if (!seo || typeof HTMLRewriter === 'undefined') {
    return baseResponse;
  }

  const targetSeo = seo;
  const baseCanonical = targetSeo.canonical;
  const sep = baseCanonical.includes('?') ? '&' : '?';
  const effectiveCanonical = !isPrivateAuthPath && isEn ? `${baseCanonical}${sep}lang=en` : baseCanonical;
  const baseJsonLd = buildBaseJsonLd(brand, totalCountLabel);
  const dynamicKeywords = `${SITE_NAME}, ${brand.domain}, Nano Banana, Nano Banana 3, Nano Banana Pro, Nano Banana prompts, AI image prompts, Nano Banana 提示词, 文生图灵感库, Gemini image generation, prompt gallery, prompt anatomy`;
      const dynamicNoscript = `<main style="max-width:960px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><p><strong>${escapeHtml(SITE_NAME)} — ${totalCountLabel} Nano Banana Image Prompts</strong></p><p>Curated bilingual gallery of Nano Banana 3, Pro, and 2.1 text-to-image prompts across 12 creative categories.</p>${renderCategoryListHtml(isEn, linksIndex)}<p><a href="/pricing">Pricing</a> · <a href="/rss.xml">RSS Feed</a> · <a href="/sitemap.xml">XML Sitemap</a> · <a href="/about">About &amp; Provenance</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/aup">Acceptable Use</a> · <a href="mailto:support@bananagallery.art">support@bananagallery.art</a></p></main>`;

  return new HTMLRewriter()
    .on('html', {
      element(el) {
        el.setAttribute('lang', targetSeo.langAttr);
      },
    })
    .on('title', {
      element(el) {
        el.setInnerContent(targetSeo.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', targetSeo.description);
      },
    })
    .on('meta[name="keywords"]', {
      element(el) {
        el.setAttribute('content', dynamicKeywords);
      },
    })
    .on('meta[name="application-name"]', {
      element(el) {
        el.setAttribute('content', SITE_NAME);
      },
    })
    .on('meta[name="apple-mobile-web-app-title"]', {
      element(el) {
        el.setAttribute('content', brand.shortName);
      },
    })
    .on('meta[name="author"]', {
      element(el) {
        el.setAttribute('content', SITE_NAME);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', targetSeo.robots);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', effectiveCanonical);
      },
    })
    .on('link[rel="alternate"][hreflang="zh-CN"]', {
      element(el) {
        el.setAttribute('href', baseCanonical);
      },
    })
    .on('link[rel="alternate"][hreflang="en"]', {
      element(el) {
        el.setAttribute('href', `${baseCanonical}${sep}lang=en`);
      },
    })
    .on('link[rel="alternate"][hreflang="x-default"]', {
      element(el) {
        el.setAttribute('href', baseCanonical);
      },
    })
    .on('link[rel="alternate"][type="application/rss+xml"]', {
      element(el) {
        el.setAttribute('title', `${SITE_NAME} — Nano Banana Prompts Feed`);
        el.setAttribute('href', `${SITE_URL}/rss.xml`);
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogType);
      },
    })
    .on('meta[property="og:site_name"]', {
      element(el) {
        el.setAttribute('content', SITE_NAME);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', effectiveCanonical);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', targetSeo.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', targetSeo.description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogImage);
      },
    })
    .on('meta[property="og:image:alt"]', {
      element(el) {
        el.setAttribute('content', `${SITE_NAME} — Curated Nano Banana 3 & Pro AI Image Prompts`);
      },
    })
    .on('meta[property="og:locale"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogLocale);
      },
    })
    .on('meta[property="og:locale:alternate"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogLocaleAlt);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', targetSeo.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', targetSeo.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogImage);
      },
    })
    .on('script#nanobanana-base-jsonld', {
      element(el) {
        el.setInnerContent(escapeJsonForScript(baseJsonLd));
      },
    })
    .on('head', {
      element(el) {
        if (targetSeo.jsonLd) {
          el.append(
            `\n    <script id="nanobanana-edge-jsonld" type="application/ld+json">${escapeJsonForScript(targetSeo.jsonLd)}</script>`,
            { html: true },
          );
        }
      },
    })
    .on('#root', {
      element(el) {
        if (targetSeo.ssrBodyHtml) {
          el.setInnerContent(targetSeo.ssrBodyHtml, { html: true });
        }
      },
    })
    .on('noscript', {
      element(el) {
        el.setInnerContent(dynamicNoscript, { html: true });
      },
    })
    .transform(baseResponse);
}
