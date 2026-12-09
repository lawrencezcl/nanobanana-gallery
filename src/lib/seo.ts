import type { Category, Language, PromptCase } from '../types/case';
import type { AppRoute } from '../components/Header';

export const DEFAULT_SITE_URL = 'https://nanobanana-gallery-dxo.pages.dev';
export const SITE_NAME = 'NanoBanana Gallery';

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogImage: string;
  ogType: 'website' | 'article';
  locale: string;
  alternateLocale: string;
}

export interface SeoContext {
  origin: string;
  route: AppRoute;
  lang: Language;
  totalPublished: number;
  category: Category | null;
  activeCase: PromptCase | null;
}

export function buildRoutePath(route: AppRoute, categorySlug: string | null): string {
  if (route === 'admin') return '/admin';
  if (route === 'about') return '/about';
  if (route === 'categories') {
    return categorySlug ? `/category/${categorySlug}` : '/categories';
  }
  return '/';
}

export function buildSeoMetadata(ctx: SeoContext): SeoMetadata {
  const origin = ctx.origin || DEFAULT_SITE_URL;
  const path = buildRoutePath(ctx.route, ctx.category?.slug ?? null);
  const canonicalUrl = `${origin}${path}`;
  const defaultOgImage = `${origin}/og-cover.jpg`;
  const countLabel = ctx.totalPublished.toLocaleString();
  const isZh = ctx.lang === 'zh';

  if (ctx.route === 'admin') {
    return {
      title: isZh ? '管理后台 — NanoBanana Gallery' : 'Admin Console — NanoBanana Gallery',
      description: isZh
        ? 'NanoBanana Gallery 内部采集流水线监控与案例审核后台。'
        : 'Internal sync pipeline monitor and moderation console for NanoBanana Gallery.',
      canonicalUrl,
      robots: 'noindex, nofollow',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
    };
  }

  if (ctx.activeCase) {
    const caseTitle = isZh ? ctx.activeCase.titleZh : ctx.activeCase.titleEn;
    const rawDesc = ctx.activeCase.promptZhSummary || ctx.activeCase.promptText;
    const cleanDesc = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 150);
    const ogImage =
      ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('http')
        ? ctx.activeCase.imageUrl
        : ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('/')
          ? `${origin}${ctx.activeCase.imageUrl}`
          : defaultOgImage;

    return {
      title: `${caseTitle} — ${SITE_NAME}`,
      description: cleanDesc,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage,
      ogType: 'article',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
    };
  }

  if (ctx.route === 'categories' && ctx.category) {
    const catName = isZh ? ctx.category.nameZh : ctx.category.nameEn;
    const catDesc = isZh ? ctx.category.descZh : ctx.category.descEn;
    return {
      title: isZh
        ? `${catName} Nano Banana 提示词与图例 — ${SITE_NAME}`
        : `${catName} Nano Banana Prompts & Gallery — ${SITE_NAME}`,
      description: isZh
        ? `浏览精选${catName} Nano Banana 3 / Pro 文生图案例与原始提示词：${catDesc}支持一键复制与结构拆解。`
        : `Explore curated ${catName} prompts for Nano Banana 3 & Pro: ${catDesc} One-click prompt copy and anatomy breakdown.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
    };
  }

  if (ctx.route === 'categories') {
    return {
      title: isZh
        ? `12 大类提示词目录 — ${SITE_NAME}`
        : `12 Prompt Categories Directory — ${SITE_NAME}`,
      description: isZh
        ? `按人像自拍、产品电商、海报版式、3D 渲染、文字设计等 12 大类浏览 ${countLabel} 条 Nano Banana 提示词灵感。`
        : `Browse ${countLabel} Nano Banana prompts across 12 curated categories including portraits, product photography, posters, 3D renders, and typography.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
    };
  }

  if (ctx.route === 'about') {
    return {
      title: isZh
        ? `关于与版权合规 — ${SITE_NAME}`
        : `About, Provenance & Takedown — ${SITE_NAME}`,
      description: isZh
        ? '了解 NanoBanana Gallery 的开源提示词采集规范、C2PA 溯源元数据标注与 24 小时版权下架响应通道。'
        : 'Learn about NanoBanana Gallery open-source prompt curation, C2PA provenance metadata, and 24-hour rights takedown policy.',
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
    };
  }

  return {
    title: isZh
      ? `NanoBanana Gallery — ${countLabel} 条 Nano Banana 图文提示词灵感库`
      : `NanoBanana Gallery — ${countLabel} Nano Banana Image Prompts`,
    description: isZh
      ? `探索 ${countLabel} 条 Nano Banana 3 / Pro / 2.1 高清文生图案例与原始提示词，覆盖 12 大类创作场景，支持中英文全文检索、提示词结构解析与一键复制。`
      : `Discover ${countLabel} reusable Nano Banana 3, Pro & 2.1 AI image prompts across 12 curated categories with full-text search, anatomy breakdown, and one-click copy.`,
    canonicalUrl,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
    ogImage: defaultOgImage,
    ogType: 'website',
    locale: isZh ? 'zh_CN' : 'en_US',
    alternateLocale: isZh ? 'en_US' : 'zh_CN',
  };
}

export function buildRouteJsonLd(ctx: SeoContext): Record<string, unknown> | null {
  const origin = ctx.origin || DEFAULT_SITE_URL;
  const isZh = ctx.lang === 'zh';

  if (ctx.route === 'admin') return null;

  if (ctx.activeCase) {
    return {
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      name: isZh ? ctx.activeCase.titleZh : ctx.activeCase.titleEn,
      description: ctx.activeCase.promptText,
      contentUrl: ctx.activeCase.imageUrl || `${origin}/og-cover.jpg`,
      width: ctx.activeCase.width,
      height: ctx.activeCase.height,
      creator: {
        '@type': 'Person',
        name: ctx.activeCase.source.author,
      },
      datePublished: ctx.activeCase.publishedAt,
      keywords: ctx.activeCase.styleTags.join(', '),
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

  return null;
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

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applySeoToDocument(ctx: SeoContext): void {
  if (typeof document === 'undefined') return;
  const meta = buildSeoMetadata(ctx);

  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertLink('canonical', meta.canonicalUrl);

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
