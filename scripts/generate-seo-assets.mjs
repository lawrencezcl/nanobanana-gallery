#!/usr/bin/env node
/**
 * BananaGallery.art — Production SEO Asset Generator
 *
 * Generates from live harvested shards + curated seed cases:
 *  1. public/sitemap.xml (Sitemap Index)
 *  2. public/sitemap-core.xml (Home, Categories, 12 Category landing pages, About)
 *  3. public/sitemap-prompts-1.xml .. sitemap-prompts-4.xml (Top 2,000 prompts w/ Google Image Sitemap)
 *  4. public/data/seo-prompt-index.json (Fast O(1) lookup map for Cloudflare Edge _middleware.ts SSR)
 *  5. public/rss.xml (Valid RSS 2.0 + Atom feed for Google Discover & crawler freshness)
 *  6. public/llms.txt & public/llms-full.txt (GEO / AI Search discovery files)
 *  7. public/f9a8e7c6b5d44a1290e3c8b7a6d5e4f3.txt (IndexNow key verification file)
 */

import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://bananagallery.art';
const INDEXNOW_KEY = 'f9a8e7c6b5d44a1290e3c8b7a6d5e4f3';
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const DATA_DIR = path.join(PUBLIC_DIR, 'data');

const CATEGORIES = [
  { id: 1, slug: 'portraits-selfies', nameZh: '人像与自拍', nameEn: 'Portraits & Selfies', descEn: 'Editorial portraits, cinematic film lighting, street photography, and expressive selfies.' },
  { id: 2, slug: 'product-ecommerce', nameZh: '产品与电商', nameEn: 'Product & E-Commerce', descEn: 'Commercial studio lighting, cosmetics, packaging mockups, and conversion-ready hero shots.' },
  { id: 3, slug: 'posters-layout', nameZh: '海报与版式', nameEn: 'Posters & Layout', descEn: 'Swiss grids, magazine covers, exhibition posters, and native text-in-image graphic layouts.' },
  { id: 4, slug: 'illustration-art', nameZh: '插画与艺术', nameEn: 'Illustration & Art', descEn: 'Gouache storybooks, editorial vector art, watercolor, and expressive painterly worlds.' },
  { id: 5, slug: 'photography', nameZh: '摄影风格', nameEn: 'Photography', descEn: 'Analog 35mm film, medium format, architectural dusk, macro, and documentary photography.' },
  { id: 6, slug: 'characters-ip', nameZh: '角色与 IP', nameEn: 'Characters & IP', descEn: 'Original character sheets, blind-box mascots, game turnarounds, and stylized avatars.' },
  { id: 7, slug: '3d-rendering', nameZh: '3D 与渲染', nameEn: '3D & Rendering', descEn: 'Isometric architectural worlds, Octane/Blender PBR materials, clay dioramas, and glass renders.' },
  { id: 8, slug: 'typography', nameZh: '文字设计', nameEn: 'Typography Design', descEn: 'Bilingual Chinese & English lettering, 3D sculpted type, editorial specimens, and logo marks.' },
  { id: 9, slug: 'stickers-assets', nameZh: '贴纸与素材', nameEn: 'Stickers & Assets', descEn: 'Die-cut sticker packs, UI icon sets, transparent assets, and reusable brand elements.' },
  { id: 10, slug: 'scenes-environments', nameZh: '场景与环境', nameEn: 'Scenes & Environments', descEn: 'Atmospheric architecture, serene interiors, natural landscapes, and world-building plates.' },
  { id: 11, slug: 'memes-fun', nameZh: '梗图与趣味', nameEn: 'Memes & Fun', descEn: 'Playful visual gags, comic strips, surreal juxtapositions, and viral social creatives.' },
  { id: 12, slug: 'scifi-fantasy', nameZh: '科幻与奇幻', nameEn: 'Sci-Fi & Fantasy', descEn: 'Cyberpunk megacities, orbital habitats, mecha concepts, and mythical realms.' },
];

const CAT_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

// Highlighted curated seed entries (guaranteed in /prompt/:id edge index & top sitemap)
const SEED_SEO_ENTRIES = [
  {
    id: 'nb-2026-001',
    titleZh: '新宿雨夜 90s 胶片闪灯街头人像',
    titleEn: '90s Shinjuku Rainy Alley Flash Portrait',
    prompt: '90s documentary flash editorial portrait of a young woman holding a clear umbrella in a rain-slicked Shinjuku alley at dusk, warm tungsten shopfront glow reflecting on wet asphalt, Kodak Portra 400 film grain, Leica M6 35mm photography',
    catId: 1,
    model: 'nano-banana-3',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T10:00:00Z',
    qualityScore: 98,
    views: 2841,
  },
  {
    id: 'nb-2026-002',
    titleZh: '植物琥珀香水瓶洞石静物产品海报',
    titleEn: 'Botanical Amber Perfume Bottle on Travertine',
    prompt: 'Commercial luxury product photography of an amber glass botanical perfume bottle resting on raw travertine stone plinth, dappled morning eucalyptus leaf shadows on warm limestone wall, crisp minimalist black serif typography',
    catId: 2,
    model: 'nano-banana-3',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T09:30:00Z',
    qualityScore: 97,
    views: 2410,
  },
  {
    id: 'nb-2026-003',
    titleZh: '包豪斯 2026 瑞士国际主义建筑展海报',
    titleEn: 'Bauhaus 2026 Swiss International Architecture Poster',
    prompt: 'Swiss International Typographic Style architectural exhibition poster printed on textured cotton rag paper, bold vermilion red and charcoal black diagonal geometric grid, crisp Helvetica Neue typography reading BAUHAUS ARCHIV 2026',
    catId: 3,
    model: 'nano-banana-pro',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T09:00:00Z',
    qualityScore: 99,
    views: 3120,
  },
  {
    id: 'nb-2026-004',
    titleZh: '京都猫咖啡馆午后抹茶水粉绘本插画',
    titleEn: 'Kyoto Cat Cafe Matcha Gouache Storybook',
    prompt: 'Warm hand-painted gouache picture book illustration of a sunlit wooden Kyoto cat cafe in late afternoon, calico cats napping on tatami mats beside potted monstera and matcha lattes, soft studio Ghibli inspired natural light',
    catId: 4,
    model: 'nano-banana-3',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T08:30:00Z',
    qualityScore: 96,
    views: 2180,
  },
  {
    id: 'nb-2026-005',
    titleZh: '蓝调时刻阿尔卑斯湖畔清水混凝土悬挑展馆',
    titleEn: 'Alpine Lake Cantilevered Concrete Pavilion at Blue Hour',
    prompt: 'Architectural visualization of a cantilevered board-formed concrete museum pavilion overlooking a glassy Alpine lake at blue hour, warm recessed interior gallery glow, Octane Render hyper-realistic reflections, 8K',
    catId: 7,
    model: 'nano-banana-3',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T08:00:00Z',
    qualityScore: 97,
    views: 1960,
  },
  {
    id: 'nb-2026-006',
    titleZh: '土星光环轨道生态玻璃穹顶植物园',
    titleEn: 'Orbital Botanical Conservatory Facing Saturn Rings',
    prompt: 'Widescreen sci-fi concept art of an orbital botanical glass conservatory hovering above Saturn rings, lush bioluminescent ferns under brass geodesic ribs, dramatic rim light from distant sun, cinematic 4K matte painting',
    catId: 12,
    model: 'nano-banana-3',
    imageUrl: 'https://bananagallery.art/og-cover.jpg',
    publishedAt: '2026-12-08T07:30:00Z',
    qualityScore: 98,
    views: 2290,
  },
];

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanText(str, maxLen = 180) {
  return String(str ?? '')
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isValidHttpsUrl(url) {
  return typeof url === 'string' && /^https:\/\/[^\s<>"]+$/.test(url);
}

function loadHarvestedCases() {
  const manifestPath = path.join(DATA_DIR, 'catalog-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { manifest: null, items: [] };
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const items = [];
  for (const shardName of manifest.shards || []) {
    const shardPath = path.join(DATA_DIR, shardName);
    if (!fs.existsSync(shardPath)) continue;
    const raw = JSON.parse(fs.readFileSync(shardPath, 'utf8'));
    if (Array.isArray(raw)) {
      for (const row of raw) {
        items.push(row);
      }
    }
  }
  return { manifest, items };
}

function main() {
  const today = new Date().toISOString().slice(0, 10);
  const nowRfc2822 = new Date().toUTCString();
  const { manifest, items } = loadHarvestedCases();

  const totalCatalogCount = (manifest?.totalCases || items.length) + 24;
  const categoryCounts = manifest?.categoryCounts || {};

  // Rank harvested items by quality + views, ensuring balanced coverage across all 12 categories
  const byCategory = new Map();
  for (const cat of CATEGORIES) byCategory.set(cat.id, []);

  for (const row of items) {
    if (!row?.id || !isValidHttpsUrl(row.img)) continue;
    const list = byCategory.get(row.cat);
    if (list) list.push(row);
  }

  for (const list of byCategory.values()) {
    list.sort((a, b) => (b.q || 85) * 1000 + (b.v || 0) - ((a.q || 85) * 1000 + (a.v || 0)));
  }

  // Round-robin select top 2,000 diverse, high-quality prompts across all 12 categories
  const MAX_INDEXED_PROMPTS = 2000;
  const selected = [...SEED_SEO_ENTRIES];
  const seenIds = new Set(selected.map((s) => s.id));
  const cursors = new Map(CATEGORIES.map((c) => [c.id, 0]));

  while (selected.length < MAX_INDEXED_PROMPTS) {
    let addedInPass = false;
    for (const cat of CATEGORIES) {
      if (selected.length >= MAX_INDEXED_PROMPTS) break;
      const list = byCategory.get(cat.id) || [];
      const idx = cursors.get(cat.id) || 0;
      if (idx < list.length) {
        const row = list[idx];
        cursors.set(cat.id, idx + 1);
        if (!seenIds.has(row.id)) {
          seenIds.add(row.id);
          selected.push({
            id: row.id,
            titleZh: cleanText(row.tZh || row.tEn || row.p, 90),
            titleEn: cleanText(row.tEn || row.tZh || row.p, 90),
            prompt: cleanText(row.p || '', 240),
            catId: row.cat,
            model: row.m || 'nano-banana-pro',
            imageUrl: row.img,
            publishedAt: row.pub || new Date().toISOString(),
            qualityScore: row.q || 90,
            views: row.v || 100,
          });
          addedInPass = true;
        }
      }
    }
    if (!addedInPass) break;
  }

  // 1. Write public/sitemap-core.xml
  const coreUrls = [
    {
      loc: `${SITE_URL}/`,
      priority: '1.0',
      changefreq: 'daily',
      hreflang: true,
    },
    {
      loc: `${SITE_URL}/categories`,
      priority: '0.9',
      changefreq: 'daily',
      hreflang: true,
    },
    ...CATEGORIES.map((cat) => ({
      loc: `${SITE_URL}/category/${cat.slug}`,
      priority: '0.85',
      changefreq: 'daily',
      hreflang: true,
    })),
    {
      loc: `${SITE_URL}/about`,
      priority: '0.6',
      changefreq: 'weekly',
      hreflang: true,
    },
  ];

  const sitemapCoreXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${coreUrls
  .map((u) => {
    const sep = u.loc.includes('?') ? '&amp;' : '?';
    const alternates = u.hreflang
      ? `
    <xhtml:link rel="alternate" hreflang="zh-CN" href="${u.loc}${sep}lang=zh" />
    <xhtml:link rel="alternate" hreflang="en" href="${u.loc}${sep}lang=en" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${u.loc}" />`
      : '';
    return `  <url>
    <loc>${u.loc}</loc>${alternates}
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`;
  })
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap-core.xml'), sitemapCoreXml, 'utf8');

  // 2. Write sharded Image Sitemaps (500 prompts per sitemap -> 4 crisp XML files)
  const PER_SITEMAP = 500;
  const promptSitemapFiles = [];
  for (let i = 0; i < selected.length; i += PER_SITEMAP) {
    const chunk = selected.slice(i, i + PER_SITEMAP);
    const num = Math.floor(i / PER_SITEMAP) + 1;
    const filename = `sitemap-prompts-${num}.xml`;
    promptSitemapFiles.push(filename);

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${chunk
  .map((item) => {
    const lastmod = String(item.publishedAt || today).slice(0, 10);
    const title = cleanText(item.titleEn || item.titleZh, 100);
    const caption = cleanText(item.prompt, 160);
    const imageBlock = isValidHttpsUrl(item.imageUrl)
      ? `
    <image:image>
      <image:loc>${escapeXml(item.imageUrl)}</image:loc>
      <image:title>${escapeXml(title)}</image:title>
      <image:caption>${escapeXml(caption)}</image:caption>
    </image:image>`
      : '';
    return `  <url>
    <loc>${SITE_URL}/prompt/${encodeURIComponent(item.id)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>${imageBlock}
  </url>`;
  })
  .join('\n')}
</urlset>
`;
    fs.writeFileSync(path.join(PUBLIC_DIR, filename), xml, 'utf8');
  }

  // 3. Write public/sitemap.xml as Sitemap Index
  const allSitemaps = ['sitemap-core.xml', ...promptSitemapFiles];
  const sitemapIndexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allSitemaps
  .map(
    (file) => `  <sitemap>
    <loc>${SITE_URL}/${file}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`,
  )
  .join('\n')}
</sitemapindex>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapIndexXml, 'utf8');

  // 4. Write public/data/seo-prompt-index.json (Fast O(1) lookup for Cloudflare Edge _middleware.ts)
  const edgeIndex = {};
  for (const item of selected) {
    const cat = CAT_BY_ID.get(item.catId);
    edgeIndex[item.id] = {
      t: cleanText(item.titleZh || item.titleEn, 85),
      te: cleanText(item.titleEn || item.titleZh, 85),
      d: cleanText(item.prompt, 155),
      i: item.imageUrl,
      c: cat?.slug || 'portraits-selfies',
      cn: cat?.nameZh || '精选案例',
      ce: cat?.nameEn || 'Featured',
      m: item.model,
      dt: String(item.publishedAt || today).slice(0, 10),
    };
  }
  fs.writeFileSync(
    path.join(DATA_DIR, 'seo-prompt-index.json'),
    JSON.stringify(edgeIndex),
    'utf8',
  );

  // 5. Write public/rss.xml (Valid RSS 2.0 + Atom feed of top 60 curated prompts)
  const rssItems = selected.slice(0, 60);
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>BananaGallery.art — Nano Banana Image Prompts Feed</title>
    <link>${SITE_URL}/</link>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Latest curated Nano Banana 3, Pro &amp; 2.1 AI image prompts across 12 creative categories (${totalCatalogCount.toLocaleString()}+ verified prompts).</description>
    <language>zh-CN</language>
    <lastBuildDate>${nowRfc2822}</lastBuildDate>
    <ttl>240</ttl>
${rssItems
  .map((item) => {
    const cat = CAT_BY_ID.get(item.catId);
    const link = `${SITE_URL}/prompt/${encodeURIComponent(item.id)}`;
    const pubDate = new Date(item.publishedAt || Date.now()).toUTCString();
    const mediaTag = isValidHttpsUrl(item.imageUrl)
      ? `\n      <media:content url="${escapeXml(item.imageUrl)}" medium="image" />`
      : '';
    return `    <item>
      <title>${escapeXml(cleanText(item.titleZh || item.titleEn, 110))}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${escapeXml(cat?.nameEn || 'AI Prompts')}</category>
      <description>${escapeXml(cleanText(item.prompt, 220))}</description>${mediaTag}
    </item>`;
  })
  .join('\n')}
  </channel>
</rss>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'rss.xml'), rssXml, 'utf8');

  // 6. Write public/llms.txt & public/llms-full.txt (GEO / AI Search Optimization)
  const categoryLines = CATEGORIES.map((cat) => {
    const count = Number(categoryCounts[String(cat.id)] || 0) + 2;
    return `- [${cat.nameEn} / ${cat.nameZh}](${SITE_URL}/category/${cat.slug}): ${count.toLocaleString()} prompts — ${cat.descEn}`;
  }).join('\n');

  const shardCount = manifest?.shards?.length || 36;
  const llmsTxt = `# BananaGallery.art (NanoBanana Gallery)

> Bilingual (Chinese & English) AI image prompt inspiration archive indexing ${totalCatalogCount.toLocaleString()}+ reusable Nano Banana 3, Nano Banana Pro, and Nano Banana 2.1 text-to-image examples across 12 curated categories.

## Core Navigation
- [Explore Gallery](${SITE_URL}/): Rotating editorial theme & hero artwork showcase, full-text bilingual search, model/aspect/resolution filters, Gallery Daylight / Studio Darkroom themes, and widescreen masonry gallery.
- [12 Prompt Categories](${SITE_URL}/categories): Complete taxonomy directory covering all creative disciplines.
- [About, Provenance & Compliance](${SITE_URL}/about): Open-source attribution across 15 repositories, C2PA provenance transparency, and 24-hour takedown workflow.

## 12 Curated Categories
${categoryLines}

## Feeds, Sitemaps & Machine-Readable Data
- [XML Sitemap Index](${SITE_URL}/sitemap.xml): Indexes core landing pages plus 2,000 top verified prompt detail pages with Google Image Sitemap metadata.
- [RSS 2.0 Feed](${SITE_URL}/rss.xml): Latest 60 curated Nano Banana prompts.
- [Catalog Manifest (JSON)](${SITE_URL}/data/catalog-manifest.json): Live totals, 12-category distribution, model breakdown, and ${shardCount} sharded JSON bundles.
- [Extended AI Context](${SITE_URL}/llms-full.txt): Detailed taxonomy, sample prompts, and citation guidelines.
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt, 'utf8');

  const topShowcaseLines = selected
    .slice(0, 24)
    .map((item) => {
      const cat = CAT_BY_ID.get(item.catId);
      return `- **${cleanText(item.titleEn || item.titleZh, 90)}** (${cat?.nameEn || 'Gallery'} · \`${item.model}\`)\n  - URL: ${SITE_URL}/prompt/${item.id}\n  - Prompt: ${cleanText(item.prompt, 220)}`;
    })
    .join('\n');

  const llmsFullTxt = `${llmsTxt}
## Open-Source Data Provenance
BananaGallery.art aggregates and deduplicates (via pHash + 64-bit SimHash + bilingual SFW filtering) every 4 hours from 15 public GitHub repositories:
1. EvoLinkAI/Awesome-Nano-Banana-3-prompt-library
2. RaphaelAI-OpenLab/awesome-nano-banana-3-prompts
3. xianyu110/awesome-nano-banana-3-prompts
4. ailingqu/awesome-nano-banana-3-prompts
5. jqy-yo/awesome-gpt-image-2-prompts
6. ych-chen/awesome-ai-image-prompts
7. davidwuw0811-boop/awesome-gpt-image2-prompts
8. yukkcat/image-prompts
9. YouMind-OpenLab/nano-banana-pro
10. YouMind-OpenLab/gpt-image-2-prompts-search
11. YouMind-OpenLab/ai-image-prompts-skill
12. jau123/nanobanana-trending-prompts
13. songguoxs/gpt4o-image-prompts
14. freestylefly/awesome-gpt-image-2
15. glidea/banana-prompt-quicker

## URL Structure & Query Parameters
- Homepage (Chinese default): \`${SITE_URL}/\` or \`${SITE_URL}/?lang=zh\`
- Homepage (English): \`${SITE_URL}/?lang=en\`
- Full-text search: \`${SITE_URL}/?q={keyword}\`
- Category landing page: \`${SITE_URL}/category/{slug}\`
- Individual prompt detail page: \`${SITE_URL}/prompt/{id}\`

## Featured Curated Prompt Examples
${topShowcaseLines}
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms-full.txt'), llmsFullTxt, 'utf8');

  // 7. Write IndexNow key verification file
  fs.writeFileSync(path.join(PUBLIC_DIR, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, 'utf8');

  const indexSizeKb = Math.round(
    fs.statSync(path.join(DATA_DIR, 'seo-prompt-index.json')).size / 1024,
  );
  console.log('=== SEO ASSETS GENERATED ===');
  console.log(`Catalog Total: ${totalCatalogCount}`);
  console.log(`Sitemap Index: sitemap.xml -> ${allSitemaps.join(', ')}`);
  console.log(`Indexed Prompt Permalinks: ${selected.length} (with Image Sitemaps)`);
  console.log(`Edge Prompt Lookup Index: seo-prompt-index.json (${indexSizeKb} KB)`);
  console.log(`RSS Feed: rss.xml (${rssItems.length} items)`);
  console.log(`GEO Files: llms.txt + llms-full.txt + IndexNow key`);
}

main();
