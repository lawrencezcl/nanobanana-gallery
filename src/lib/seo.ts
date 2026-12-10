import type { Category, Language, PromptCase } from '../types/case';
import type { AppRoute } from '../components/Header';

export const DEFAULT_SITE_URL = 'https://bananagallery.art';
export const SITE_NAME = 'BananaGallery.art';

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogImage: string;
  ogType: 'website' | 'article';
  locale: string;
  alternateLocale: string;
  hreflangZh: string;
  hreflangEn: string;
  hreflangDefault: string;
}

export interface SeoContext {
  origin: string;
  route: AppRoute;
  lang: Language;
  totalPublished: number;
  category: Category | null;
  activeCase: PromptCase | null;
}

export function buildRoutePath(
  route: AppRoute,
  categorySlug: string | null,
  promptId?: string | null,
): string {
  if (route === 'admin') return '/admin';
  if (promptId) return `/prompt/${encodeURIComponent(promptId)}`;
  if (route === 'pavilion') return '/3d';
  if (route === 'about') return '/about';
  if (route === 'categories') {
    return categorySlug ? `/category/${categorySlug}` : '/categories';
  }
  return '/';
}

function normalizeOrigin(origin: string): string {
  if (!origin) return DEFAULT_SITE_URL;
  return origin.replace(/\/+$/, '');
}

function buildHreflangs(canonicalUrl: string): {
  hreflangZh: string;
  hreflangEn: string;
  hreflangDefault: string;
} {
  const sep = canonicalUrl.includes('?') ? '&' : '?';
  return {
    hreflangZh: `${canonicalUrl}${sep}lang=zh`,
    hreflangEn: `${canonicalUrl}${sep}lang=en`,
    hreflangDefault: canonicalUrl,
  };
}

export function buildSeoMetadata(ctx: SeoContext): SeoMetadata {
  const origin = normalizeOrigin(ctx.origin);
  const path = buildRoutePath(
    ctx.route,
    ctx.category?.slug ?? null,
    ctx.route === 'admin' ? null : ctx.activeCase?.id ?? null,
  );
  const canonicalUrl = `${origin}${path}`;
  const defaultOgImage = `${origin}/og-cover.jpg`;
  const countLabel = ctx.totalPublished.toLocaleString();
  const isZh = ctx.lang === 'zh';
  const hreflangs = buildHreflangs(canonicalUrl);

  if (ctx.route === 'admin') {
    return {
      title: isZh ? `管理后台 — ${SITE_NAME}` : `Admin Console — ${SITE_NAME}`,
      description: isZh
        ? `${SITE_NAME} 内部采集流水线监控与案例审核后台。`
        : `Internal sync pipeline monitor and moderation console for ${SITE_NAME}.`,
      canonicalUrl,
      robots: 'noindex, nofollow',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.activeCase) {
    const caseTitle = (isZh ? ctx.activeCase.titleZh : ctx.activeCase.titleEn).trim();
    const rawDesc = ctx.activeCase.promptZhSummary || ctx.activeCase.promptText;
    const cleanDesc = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 152);
    const ogImage =
      ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('http')
        ? ctx.activeCase.imageUrl
        : ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('/')
          ? `${origin}${ctx.activeCase.imageUrl}`
          : defaultOgImage;

    return {
      title: `${caseTitle} | ${SITE_NAME}`,
      description:
        cleanDesc.length >= 60
          ? cleanDesc
          : isZh
            ? `${caseTitle} — Nano Banana 原始提示词、构图参数与一键复制模板，收录于 ${SITE_NAME}。`
            : `${caseTitle} — Reusable Nano Banana AI image prompt, model parameters, and anatomy breakdown on ${SITE_NAME}.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogImage,
      ogType: 'article',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'categories' && ctx.category) {
    const catName = isZh ? ctx.category.nameZh : ctx.category.nameEn;
    const catDesc = isZh ? ctx.category.descZh : ctx.category.descEn;
    return {
      title: isZh
        ? `${catName} Nano Banana 提示词库 — ${SITE_NAME}`
        : `${catName} Nano Banana Prompts — ${SITE_NAME}`,
      description: isZh
        ? `浏览精选${catName} Nano Banana 3 / Pro 文生图案例与原始提示词：${catDesc}支持中英文筛选、结构拆解与一键复制。`
        : `Explore curated ${catName} prompts for Nano Banana 3 & Pro: ${catDesc} Bilingual search, prompt anatomy breakdown, and one-click copy.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'categories') {
    return {
      title: isZh
        ? `12 大类 Nano Banana 提示词目录 — ${SITE_NAME}`
        : `12 Nano Banana Prompt Categories — ${SITE_NAME}`,
      description: isZh
        ? `按人像自拍、产品电商、海报版式、3D 渲染、文字设计等 12 大创作分类浏览 ${countLabel}+ 条 Nano Banana 提示词与实测图例。`
        : `Browse ${countLabel}+ curated Nano Banana prompts across 12 disciplines including portraits, e-commerce, posters, 3D renders, and typography.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'pavilion') {
    return {
      title: isZh
        ? `3D 建筑空间展馆 — ${SITE_NAME}`
        : `3D Architectural Pavilion — ${SITE_NAME}`,
      description: isZh
        ? `步入 BananaGallery.art 实时 Three.js 3D 建筑空间展馆：穹顶回廊、双螺旋星环与全景导演剖析台三大沉浸场景，近距离赏析 Nano Banana 旗舰大片与提示词拆解。`
        : `Step inside the interactive Three.js 3D Architectural Pavilion on BananaGallery.art featuring Rotunda, Helix, and Atelier scenes with live studio lighting and prompt inspection.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'about') {
    return {
      title: isZh
        ? `关于、数据溯源与版权合规 — ${SITE_NAME}`
        : `About, Provenance & Takedown — ${SITE_NAME}`,
      description: isZh
        ? '了解 BananaGallery.art 的 5 大开源提示词信源、pHash/SimHash 双层去重标准、C2PA 凭证标注与 24 小时版权下架通道。'
        : 'Learn about BananaGallery.art open-source curation across 5 repositories, dual-layer deduplication, C2PA provenance, and 24-hour takedown policy.',
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  return {
    title: isZh
      ? `${SITE_NAME} — ${countLabel} 条 Nano Banana 提示词灵感库`
      : `${SITE_NAME} — ${countLabel} Nano Banana Image Prompts`,
    description: isZh
      ? `探索 ${countLabel} 条 Nano Banana 3 / Pro / 2.1 高清文生图案例与原始提示词，覆盖 12 大创作分类，支持中英文全文检索、语法拆解与一键复制。`
      : `Explore ${countLabel} curated Nano Banana 3, Pro & 2.1 AI image prompts across 12 categories with bilingual search, anatomy breakdown, and one-click copy.`,
    canonicalUrl,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogImage: defaultOgImage,
    ogType: 'website',
    locale: isZh ? 'zh_CN' : 'en_US',
    alternateLocale: isZh ? 'en_US' : 'zh_CN',
    ...hreflangs,
  };
}

export function buildRouteJsonLd(ctx: SeoContext): Record<string, unknown> | null {
  const origin = normalizeOrigin(ctx.origin);
  const isZh = ctx.lang === 'zh';

  if (ctx.route === 'admin') return null;

  if (ctx.activeCase) {
    const promptUrl = `${origin}/prompt/${encodeURIComponent(ctx.activeCase.id)}`;
    const title = isZh ? ctx.activeCase.titleZh : ctx.activeCase.titleEn;
    const breadcrumbItems: Array<Record<string, unknown>> = [
      {
        '@type': 'ListItem',
        position: 1,
        name: SITE_NAME,
        item: `${origin}/`,
      },
    ];
    if (ctx.category) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 2,
        name: isZh ? ctx.category.nameZh : ctx.category.nameEn,
        item: `${origin}/category/${ctx.category.slug}`,
      });
    }
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: title,
      item: promptUrl,
    });

    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ImageObject',
          '@id': `${promptUrl}#image`,
          name: title,
          headline: title,
          description: ctx.activeCase.promptText,
          contentUrl: ctx.activeCase.imageUrl || `${origin}/og-cover.jpg`,
          url: promptUrl,
          width: ctx.activeCase.width,
          height: ctx.activeCase.height,
          encodingFormat: 'image/jpeg',
          inLanguage: isZh ? 'zh-CN' : 'en',
          creator: {
            '@type': 'Person',
            name: ctx.activeCase.source.author || 'Community Creator',
          },
          datePublished: ctx.activeCase.publishedAt,
          keywords: [ctx.activeCase.model, ...ctx.activeCase.styleTags].join(', '),
          creditText: `${ctx.activeCase.source.siteName} · ${ctx.activeCase.source.author}`,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbItems,
        },
      ],
    };
  }

  if (ctx.route === 'categories' && ctx.category) {
    const catName = isZh ? ctx.category.nameZh : ctx.category.nameEn;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: `${catName} — ${SITE_NAME}`,
          description: isZh ? ctx.category.descZh : ctx.category.descEn,
          url: `${origin}/category/${ctx.category.slug}`,
          inLanguage: isZh ? 'zh-CN' : 'en',
          isPartOf: { '@id': `${origin}/#website` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: SITE_NAME,
              item: `${origin}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: isZh ? '分类目录' : 'Categories',
              item: `${origin}/categories`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: catName,
              item: `${origin}/category/${ctx.category.slug}`,
            },
          ],
        },
      ],
    };
  }

  if (ctx.route === 'pavilion') {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: isZh ? `3D 建筑空间展馆 — ${SITE_NAME}` : `3D Architectural Pavilion — ${SITE_NAME}`,
      url: `${origin}/3d`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  if (ctx.route === 'about') {
    return {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: isZh ? `关于与版权合规 — ${SITE_NAME}` : `About & Compliance — ${SITE_NAME}`,
      url: `${origin}/about`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  // Homepage Dataset JSON-LD for Google Dataset Search
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'BananaGallery.art Open-Source Nano Banana Prompt Dataset',
    description: `Curated bilingual dataset of ${ctx.totalPublished.toLocaleString()}+ verified Nano Banana 3, Pro, and 2.1 text-to-image prompts across 12 creative categories with pHash/SimHash deduplication.`,
    url: `${origin}/`,
    identifier: `${origin}/data/catalog-manifest.json`,
    inLanguage: ['zh-CN', 'en'],
    keywords: [
      'Nano Banana prompts',
      'AI image prompts',
      'Gemini image generation',
      'text-to-image dataset',
      '文生图提示词',
    ],
    creator: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${origin}/`,
    },
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: 'application/json',
        contentUrl: `${origin}/data/catalog-manifest.json`,
      },
    ],
    isAccessibleForFree: true,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string): void {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applySeoToDocument(ctx: SeoContext): void {
  if (typeof document === 'undefined') return;
  const meta = buildSeoMetadata(ctx);

  document.documentElement.lang = ctx.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertLink('canonical', meta.canonicalUrl);
  upsertLink('alternate', meta.hreflangZh, 'zh-CN');
  upsertLink('alternate', meta.hreflangEn, 'en');
  upsertLink('alternate', meta.hreflangDefault, 'x-default');

  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:image', meta.ogImage);
  upsertMeta('property', 'og:locale', meta.locale);
  upsertMeta('property', 'og:locale:alternate', meta.alternateLocale);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', meta.ogImage);

  const dynamicLd = buildRouteJsonLd(ctx);
  const scriptId = 'nanobanana-dynamic-jsonld';
  const existing = document.getElementById(scriptId);
  if (dynamicLd) {
    const script = existing || document.createElement('script');
    script.id = scriptId;
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(dynamicLd);
    if (!existing) document.head.appendChild(script);
  } else if (existing) {
    existing.remove();
  }
}
