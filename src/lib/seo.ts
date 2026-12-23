import type { Category, Language, PromptCase } from '../types/case';
import type { AppRoute } from '../components/Header';
import { DEFAULT_SITE_ORIGIN, resolveSiteBrand } from './siteBrand';

export const DEFAULT_SITE_URL = DEFAULT_SITE_ORIGIN;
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
  if (route === 'pricing') return '/pricing';
  if (route === 'login') return '/login';
  if (route === 'account') return '/account';
  if (promptId) return `/prompt/${encodeURIComponent(promptId)}`;
  if (route === 'pavilion') return '/3d';
  if (route === 'videos') return '/videos';
  if (route === 'about') return '/about';
  if (route === 'terms') return '/terms';
  if (route === 'privacy') return '/privacy';
  if (route === 'aup') return '/aup';
  if (route === 'categories') {
    return categorySlug ? `/category/${categorySlug}` : '/categories';
  }
  return '/';
}

function normalizeOrigin(origin: string): string {
  if (!origin) return DEFAULT_SITE_URL;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return origin.replace(/\/+$/, '');
    }
  } catch {
    // Fall through to the exclusive canonical origin.
  }
  return DEFAULT_SITE_URL;
}

function buildHreflangs(baseUrl: string): {
  hreflangZh: string;
  hreflangEn: string;
  hreflangDefault: string;
} {
  const sep = baseUrl.includes('?') ? '&' : '?';
  return {
    hreflangZh: baseUrl,
    hreflangEn: `${baseUrl}${sep}lang=en`,
    hreflangDefault: baseUrl,
  };
}

export function buildSeoMetadata(ctx: SeoContext): SeoMetadata {
  const origin = normalizeOrigin(ctx.origin);
  const siteName = resolveSiteBrand(origin).brandName;
  const isPrivateRoute = ctx.route === 'admin' || ctx.route === 'login' || ctx.route === 'account';
  const path = buildRoutePath(
    ctx.route,
    ctx.category?.slug ?? null,
    isPrivateRoute || ctx.route === 'pricing'
      ? null
      : ctx.activeCase?.id ?? null,
  );
  const baseCanonicalUrl = `${origin}${path}`;
  const isZh = ctx.lang === 'zh';
  const canonicalUrl = !isPrivateRoute && !isZh ? `${baseCanonicalUrl}?lang=en` : baseCanonicalUrl;
  const defaultOgImage = `${origin}/og-cover.jpg`;
  const countLabel = ctx.totalPublished.toLocaleString();
  const hreflangs = buildHreflangs(baseCanonicalUrl);

  if (ctx.route === 'admin') {
    return {
      title: isZh ? `管理后台 — ${siteName}` : `Admin Console — ${siteName}`,
      description: isZh
        ? `${siteName} 内部采集流水线监控与案例审核后台。`
        : `Internal sync pipeline monitor and moderation console for ${siteName}.`,
      canonicalUrl,
      robots: 'noindex, nofollow',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'login' || ctx.route === 'account') {
    const isAccount = ctx.route === 'account';
    return {
      title: isAccount
        ? isZh
          ? `会员中心与云端收藏 — ${siteName}`
          : `Member Account & Cloud Bookmarks — ${siteName}`
        : isZh
          ? `无密码邮箱登录 — ${siteName}`
          : `Sign In with Magic Link — ${siteName}`,
      description: isZh
        ? `管理您的 ${siteName} 会员权益、云端收藏夹与批量提示词导出。`
        : `Manage your ${siteName} Pro membership, synced cloud bookmarks, and batch prompt exports.`,
      canonicalUrl,
      robots: 'noindex, nofollow',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'pricing') {
    return {
      title: isZh ? `定价与 Pro 会员方案 — ${siteName}` : `Pricing & Pro Plans — ${siteName}`,
      description: isZh
        ? `免费浏览全站 ${countLabel} 条 Nano Banana 提示词，升级 Pro（$8/月）或 Studio（$24/月）解锁跨设备云端收藏夹、CSV/JSON 批量导出与 API 额度。`
        : `Browse all ${countLabel} Nano Banana prompts free forever. Upgrade to Pro ($8/mo) or Studio ($24/mo) for cloud bookmarks, batch CSV/JSON exports, and API access.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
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
          : `${origin}/og/p/${encodeURIComponent(ctx.activeCase.id)}.svg`;

    return {
      title: `${caseTitle} | ${siteName}`,
      description:
        cleanDesc.length >= 60
          ? cleanDesc
          : isZh
            ? `${caseTitle} — Nano Banana 原始提示词、构图参数与一键复制模板，收录于 ${siteName}。`
            : `${caseTitle} — Reusable Nano Banana AI image prompt, model parameters, and anatomy breakdown on ${siteName}.`,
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
        ? `${catName} Nano Banana 提示词库 — ${siteName}`
        : `${catName} Nano Banana Prompts — ${siteName}`,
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
        ? `12 大类 Nano Banana 提示词目录 — ${siteName}`
        : `12 Nano Banana Prompt Categories — ${siteName}`,
      description: isZh
        ? `按人像自拍、产品电商、海报版式、3D 渲染、文字设计等 12 大创作分类浏览 ${countLabel} 条 Nano Banana 提示词与实测图例。`
        : `Browse ${countLabel} curated Nano Banana prompts across 12 disciplines including portraits, e-commerce, posters, 3D renders, and typography.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogImage: defaultOgImage,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'videos') {
    return {
      title: isZh ? `视频画廊与视频提示词 — ${siteName}` : `Video Gallery & Video Prompts — ${siteName}`,
      description: isZh
        ? `浏览 ${siteName} 自制视频与公开 AI 视频提示词记录。自制条目可复制完整生成提示词；外部记录保留来源署名，仅在提供 video_url 时内嵌播放。`
        : `Browse ${siteName} owner videos and public AI-video prompt records. Copy each owner prompt, and open external records with source attribution. Players appear only when a video URL is present.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-video-preview:-1',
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
        ? `3D 建筑空间展馆 — ${siteName}`
        : `3D Architectural Pavilion — ${siteName}`,
      description: isZh
        ? `步入 ${siteName} 实时 Three.js 3D 建筑空间展馆：穹顶回廊、双螺旋星环与全景导演剖析台三大沉浸场景，近距离赏析 Nano Banana 旗舰大片与提示词拆解。`
        : `Step inside the interactive Three.js 3D Architectural Pavilion on ${siteName} featuring Rotunda, Helix, and Atelier scenes with live studio lighting and prompt inspection.`,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large',
      ogImage: `${origin}/images/case_3d_pavilion_1796776314233.jpg`,
      ogType: 'website',
      locale: isZh ? 'zh_CN' : 'en_US',
      alternateLocale: isZh ? 'en_US' : 'zh_CN',
      ...hreflangs,
    };
  }

  if (ctx.route === 'terms' || ctx.route === 'privacy' || ctx.route === 'aup') {
    const legal = {
      terms: {
        titleZh: `服务条款 — ${siteName}`,
        titleEn: `Terms of Service — ${siteName}`,
        descZh: `${siteName} 服务条款：服务说明、数字商品与订阅、退款政策、知识产权与联系方式。`,
        descEn: `Terms of Service for ${siteName}: service description, digital goods and subscriptions, refunds, intellectual property, and contact.`,
      },
      privacy: {
        titleZh: `隐私政策 — ${siteName}`,
        titleEn: `Privacy Policy — ${siteName}`,
        descZh: `${siteName} 隐私政策：Magic Link 登录、D1 存储、Creem 支付处理、Cookie 与数据删除。`,
        descEn: `Privacy Policy for ${siteName}: Magic Link authentication, D1 storage, Creem payment processing, cookies, and data deletion.`,
      },
      aup: {
        titleZh: `可接受使用政策 — ${siteName}`,
        titleEn: `Acceptable Use Policy — ${siteName}`,
        descZh: `${siteName} 可接受使用政策：禁止 NSFW、性明示、违法内容与版权侵权，并提供下架联系方式。`,
        descEn: `Acceptable Use Policy for ${siteName}: zero-tolerance rules for NSFW, sexually explicit, illegal, and infringing content, plus takedown contact.`,
      },
    }[ctx.route];
    return {
      title: isZh ? legal.titleZh : legal.titleEn,
      description: isZh ? legal.descZh : legal.descEn,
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
        ? `关于、数据溯源与版权合规 — ${siteName}`
        : `About, Provenance & Takedown — ${siteName}`,
      description: isZh
        ? `了解 ${siteName} 的 29 大开源提示词信源、pHash/SimHash 双层去重标准、C2PA 凭证标注与 24 小时版权下架通道。`
        : `Learn about ${siteName} open-source curation across 29 repositories, dual-layer deduplication, C2PA provenance, and 24-hour takedown policy.`,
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
      ? `${siteName} — ${countLabel} 条 Nano Banana 提示词灵感库`
      : `${siteName} — ${countLabel} Nano Banana Image Prompts`,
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
  const siteName = resolveSiteBrand(origin).brandName;
  const isZh = ctx.lang === 'zh';

  if (ctx.route === 'admin' || ctx.route === 'login' || ctx.route === 'account') return null;

  if (ctx.route === 'pricing') {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: isZh ? `定价与 Pro 会员 — ${siteName}` : `Pricing & Pro Plans — ${siteName}`,
      url: `${origin}/pricing`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  if (ctx.activeCase) {
    const promptUrl = `${origin}/prompt/${encodeURIComponent(ctx.activeCase.id)}`;
    const title = isZh ? ctx.activeCase.titleZh : ctx.activeCase.titleEn;
    const contentImage =
      ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('http')
        ? ctx.activeCase.imageUrl
        : ctx.activeCase.imageUrl && ctx.activeCase.imageUrl.startsWith('/')
          ? `${origin}${ctx.activeCase.imageUrl}`
          : `${origin}/og/p/${encodeURIComponent(ctx.activeCase.id)}.svg`;

    const breadcrumbItems: Array<Record<string, unknown>> = [
      {
        '@type': 'ListItem',
        position: 1,
        name: siteName,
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
          contentUrl: contentImage,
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
        {
          '@type': 'CreativeWork',
          '@id': `${promptUrl}#prompt`,
          name: title,
          headline: title,
          text: ctx.activeCase.promptText,
          image: contentImage,
          url: promptUrl,
          datePublished: ctx.activeCase.publishedAt,
          inLanguage: isZh ? 'zh-CN' : 'en',
          author: {
            '@type': 'Person',
            name: ctx.activeCase.source.author || 'Community Creator',
          },
          keywords: [ctx.activeCase.model, ...ctx.activeCase.styleTags].join(', '),
        },
        {
          '@type': 'HowTo',
          '@id': `${promptUrl}#howto`,
          name: isZh
            ? `如何使用 ${ctx.activeCase.model} 生成「${title}」`
            : `How to generate "${title}" with ${ctx.activeCase.model}`,
          step: [
            {
              '@type': 'HowToStep',
              position: 1,
              name: isZh ? '复制完整提示词' : 'Copy full prompt',
              text: ctx.activeCase.promptText,
            },
            {
              '@type': 'HowToStep',
              position: 2,
              name: isZh ? '配置模型与画幅参数' : 'Configure model & aspect ratio',
              text: `Model: ${ctx.activeCase.model}, Aspect Ratio: ${ctx.activeCase.aspectRatio}, Resolution: ${ctx.activeCase.resolution}.`,
            },
          ],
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
          name: `${catName} — ${siteName}`,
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
              name: siteName,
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

  if (ctx.route === 'videos') {
    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: isZh ? `视频画廊 — ${siteName}` : `Video Gallery — ${siteName}`,
      url: `${origin}/videos`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  if (ctx.route === 'pavilion') {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: isZh ? `3D 建筑空间展馆 — ${siteName}` : `3D Architectural Pavilion — ${siteName}`,
      url: `${origin}/3d`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  if (ctx.route === 'terms' || ctx.route === 'privacy' || ctx.route === 'aup') {
    const path = `/${ctx.route}`;
    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name:
        ctx.route === 'terms'
          ? isZh
            ? `服务条款 — ${siteName}`
            : `Terms of Service — ${siteName}`
          : ctx.route === 'privacy'
            ? isZh
              ? `隐私政策 — ${siteName}`
              : `Privacy Policy — ${siteName}`
            : isZh
              ? `可接受使用政策 — ${siteName}`
              : `Acceptable Use Policy — ${siteName}`,
      url: `${origin}${path}`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  if (ctx.route === 'about') {
    return {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: isZh ? `关于与版权合规 — ${siteName}` : `About & Compliance — ${siteName}`,
      url: `${origin}/about`,
      inLanguage: isZh ? 'zh-CN' : 'en',
      isPartOf: { '@id': `${origin}/#website` },
    };
  }

  // Homepage Dataset JSON-LD for Google Dataset Search
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: `${siteName} Open-Source Nano Banana Prompt Dataset`,
    description: `Curated bilingual dataset of ${ctx.totalPublished.toLocaleString()} verified Nano Banana 3, Pro, and 2.1 text-to-image prompts across 12 creative categories with pHash/SimHash deduplication.`,
    url: `${origin}/`,
    identifier: `${origin}/data/catalog-manifest.json`,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    variableMeasured: ['promptText', 'model', 'aspectRatio', 'resolution', 'category', 'qualityScore'],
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
      name: siteName,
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
  const siteName = resolveSiteBrand(normalizeOrigin(ctx.origin)).brandName;

  document.documentElement.lang = ctx.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'application-name', siteName);
  upsertMeta('name', 'author', siteName);
  upsertMeta('name', 'robots', meta.robots);
  upsertLink('canonical', meta.canonicalUrl);
  upsertLink('alternate', meta.hreflangZh, 'zh-CN');
  upsertLink('alternate', meta.hreflangEn, 'en');
  upsertLink('alternate', meta.hreflangDefault, 'x-default');

  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:site_name', siteName);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:image', meta.ogImage);
  upsertMeta('property', 'og:image:alt', `${siteName} — Curated Nano Banana 3 & Pro AI Image Prompts`);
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
