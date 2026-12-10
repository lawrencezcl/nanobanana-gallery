/**
 * Cloudflare Pages Edge SEO Middleware
 *
 * 1. 301 canonical host redirect: www.bananagallery.art -> bananagallery.art
 * 2. Prevents duplicate indexing on *.pages.dev preview hostnames via X-Robots-Tag: noindex, nofollow
 * 3. Protects /admin* with X-Robots-Tag: noindex, nofollow & Cache-Control: no-store
 * 4. Streaming HTMLRewriter Edge-SSR metadata & JSON-LD injection for:
 *    - / (with ?lang=en bilingual support)
 *    - /categories
 *    - /category/:slug (CollectionPage + BreadcrumbList)
 *    - /prompt/:id (actual artwork og:image + ImageObject + BreadcrumbList via cached seo-prompt-index.json)
 *    - /about (AboutPage)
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
  i: string;
  c: string;
  cn: string;
  ce: string;
  m: string;
  dt: string;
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

const SITE_URL = 'https://bananagallery.art';
const SITE_NAME = 'BananaGallery.art';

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

let cachedPromptIndex: Record<string, EdgePromptRecord> | null = null;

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

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function isStaticOrApiPath(pathname: string): boolean {
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/data/')
  ) {
    return true;
  }
  return /\.(js|css|json|xml|txt|svg|png|jpe?g|webp|ico|woff2?|map)$/i.test(pathname);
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
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const hostname = url.hostname.toLowerCase();

  // 1. Canonical 301 redirect: www.bananagallery.art -> bananagallery.art
  if (hostname === 'www.bananagallery.art') {
    const target = `${SITE_URL}${url.pathname}${url.search}`;
    return Response.redirect(target, 301);
  }

  const isPreviewHost = hostname.endsWith('.pages.dev');
  const isAdminPath = url.pathname === '/admin' || url.pathname.startsWith('/admin/');

  // Fast-path static assets & API routes
  if (isStaticOrApiPath(url.pathname)) {
    const res = await context.next();
    if (isPreviewHost) {
      const headers = new Headers(res.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }
    return res;
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';

  // Only transform HTML pages
  if (!contentType.includes('text/html')) {
    return response;
  }

  const headers = new Headers(response.headers);
  if (isPreviewHost || isAdminPath) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (isAdminPath) {
    headers.set('Cache-Control', 'no-store');
  }

  const isEn = url.searchParams.get('lang') === 'en';
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  let seo: ResolvedSeo | null = null;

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
    };
  } else if (pathname.startsWith('/prompt/')) {
    const rawId = decodeURIComponent(pathname.slice('/prompt/'.length).split('/')[0] || '');
    const index = await getPromptIndex(context.env, context.request.url);
    const rec = index?.[rawId];
    const promptUrl = `${SITE_URL}/prompt/${encodeURIComponent(rawId)}`;
    if (rec) {
      const titleCore = isEn ? rec.te || rec.t : rec.t || rec.te;
      const catName = isEn ? rec.ce : rec.cn;
      const ogImage = rec.i && rec.i.startsWith('https://') ? rec.i : `${SITE_URL}/og-cover.jpg`;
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
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'ImageObject',
              '@id': `${promptUrl}#image`,
              name: titleCore,
              headline: titleCore,
              description: rec.d,
              contentUrl: ogImage,
              url: promptUrl,
              datePublished: rec.dt,
              inLanguage: isEn ? 'en' : 'zh-CN',
              keywords: `${rec.m}, ${catName}, Nano Banana prompt`,
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: catName,
                  item: `${SITE_URL}/category/${rec.c}`,
                },
                { '@type': 'ListItem', position: 3, name: titleCore, item: promptUrl },
              ],
            },
          ],
        },
      };
    } else {
      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: `Prompt ${rawId} | ${SITE_NAME}`,
        description: `View reusable Nano Banana AI image prompt ${rawId} with anatomy breakdown and one-click copy on ${SITE_NAME}.`,
        canonical: promptUrl,
        robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
        ogType: 'article',
        ogImage: `${SITE_URL}/og-cover.jpg`,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
        jsonLd: null,
      };
    }
  } else if (pathname.startsWith('/category/')) {
    const slug = pathname.slice('/category/'.length).split('/')[0] || '';
    const cat = CATEGORY_MAP[slug];
    if (cat) {
      const catName = isEn ? cat.nameEn : cat.nameZh;
      const catDesc = isEn ? cat.descEn : cat.descZh;
      const catUrl = `${SITE_URL}/category/${slug}`;
      seo = {
        langAttr: isEn ? 'en' : 'zh-CN',
        title: isEn
          ? `${catName} Nano Banana Prompts — ${SITE_NAME}`
          : `${catName} Nano Banana 提示词库 — ${SITE_NAME}`,
        description: isEn
          ? `Explore curated ${catName} prompts for Nano Banana 3 & Pro: ${catDesc} One-click copy & prompt anatomy.`
          : `浏览精选${catName} Nano Banana 3 / Pro 文生图案例与原始提示词：${catDesc}支持筛选与一键复制。`,
        canonical: catUrl,
        robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
        ogType: 'website',
        ogImage: `${SITE_URL}/og-cover.jpg`,
        ogLocale: isEn ? 'en_US' : 'zh_CN',
        ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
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
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: isEn ? 'Categories' : '分类目录',
                  item: `${SITE_URL}/categories`,
                },
                { '@type': 'ListItem', position: 3, name: catName, item: catUrl },
              ],
            },
          ],
        },
      };
    }
  } else if (pathname === '/categories') {
    const urlStr = `${SITE_URL}/categories`;
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `12 Nano Banana Prompt Categories — ${SITE_NAME}`
        : `12 大类 Nano Banana 提示词目录 — ${SITE_NAME}`,
      description: isEn
        ? 'Browse 35,200+ curated Nano Banana 3 & Pro AI image prompts across 12 disciplines from portraits and e-commerce to 3D renders and typography.'
        : '按人像自拍、产品电商、海报版式、3D 渲染、文字设计等 12 大创作分类浏览 35,200+ 条 Nano Banana 提示词与实测图例。',
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: isEn ? `12 Prompt Categories — ${SITE_NAME}` : `12 大类提示词目录 — ${SITE_NAME}`,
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
        ? 'Learn about BananaGallery.art open-source curation across 15 repositories, dual-layer deduplication, C2PA provenance, and 24-hour takedown policy.'
        : '了解 BananaGallery.art 的 15 大开源提示词信源、pHash/SimHash 双层去重标准、C2PA 凭证标注与 24 小时版权下架通道。',
      canonical: urlStr,
      robots: isPreviewHost ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: isEn ? `About — ${SITE_NAME}` : `关于与版权合规 — ${SITE_NAME}`,
        url: urlStr,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
    };
  } else if (isEn || isPreviewHost) {
    seo = {
      langAttr: isEn ? 'en' : 'zh-CN',
      title: isEn
        ? `${SITE_NAME} — 35,200+ Nano Banana Image Prompts`
        : `${SITE_NAME} — 35,200+ Nano Banana 提示词灵感库`,
      description: isEn
        ? 'Explore 35,200+ curated Nano Banana 3, Pro & 2.1 AI image prompts across 12 categories with bilingual search, prompt anatomy breakdown, and one-click copy.'
        : 'BananaGallery.art 聚合 35,200+ 条 Nano Banana 3 / Pro / 2.1 高清文生图案例与原始提示词，覆盖人像、电商、海报、3D、字体等 12 大类，支持中英文检索与一键复制。',
      canonical: `${SITE_URL}/`,
      robots: isPreviewHost
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogType: 'website',
      ogImage: `${SITE_URL}/og-cover.jpg`,
      ogLocale: isEn ? 'en_US' : 'zh_CN',
      ogLocaleAlt: isEn ? 'zh_CN' : 'en_US',
      jsonLd: null,
    };
  }

  const baseResponse = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });

  if (!seo || typeof HTMLRewriter === 'undefined') {
    return baseResponse;
  }

  const targetSeo = seo;
  const sep = targetSeo.canonical.includes('?') ? '&' : '?';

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
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', targetSeo.robots);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', targetSeo.canonical);
      },
    })
    .on('link[rel="alternate"][hreflang="zh-CN"]', {
      element(el) {
        el.setAttribute('href', `${targetSeo.canonical}${sep}lang=zh`);
      },
    })
    .on('link[rel="alternate"][hreflang="en"]', {
      element(el) {
        el.setAttribute('href', `${targetSeo.canonical}${sep}lang=en`);
      },
    })
    .on('link[rel="alternate"][hreflang="x-default"]', {
      element(el) {
        el.setAttribute('href', targetSeo.canonical);
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', targetSeo.ogType);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', targetSeo.canonical);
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
    .transform(baseResponse);
}
