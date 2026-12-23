import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hammingDistanceHex,
  computeSimHash64,
  evaluateQualityGate,
  checkDuplicate,
} from './dedup';
import { parsePromptAnatomy, summarizeAnatomy } from './promptAnatomy';
import {
  filterAndSortCases,
  findSimilarCases,
  computeCategoryDistribution,
} from './searchAndFilter';
import { CATEGORIES } from '../data/categories';
import type { PromptCase } from '../types/case';

const mockCase = (overrides: Partial<PromptCase>): PromptCase => ({
  id: 'case-1',
  titleZh: '京都猫咖啡馆水粉插画',
  titleEn: 'Kyoto Cat Cafe Gouache',
  width: 1024,
  height: 1024,
  aspectRatio: '1:1',
  resolution: '2K',
  phash: 'a5f0c3918b72e410',
  promptText:
    'Editorial gouache illustration of a sunlit Kyoto cat cafe interior, ginger cat napping by matcha latte, warm afternoon lighting',
  promptLang: 'en',
  categoryId: 4,
  styleTags: ['gouache', 'storybook', 'cat-cafe'],
  model: 'nano-banana-3',
  source: {
    type: 'github',
    siteName: 'Awesome-Nano-Banana-images',
    url: 'https://github.com/example/case-1',
    author: 'kuro_art',
    capturedAt: '2026-12-09T02:00:00Z',
  },
  qualityScore: 95,
  status: 'published',
  hasC2pa: true,
  views: 420,
  copies: 88,
  publishedAt: '2026-12-09T03:00:00Z',
  createdAt: '2026-12-09T02:30:00Z',
  ...overrides,
});

test('hammingDistanceHex computes exact bit differences across 64-bit hex strings', () => {
  assert.equal(hammingDistanceHex('0000000000000000', '0000000000000000'), 0);
  assert.equal(hammingDistanceHex('0000000000000000', '000000000000000f'), 4);
  assert.equal(hammingDistanceHex('ffffffffffffffff', '0000000000000000'), 64);
});

test('computeSimHash64 is deterministic and sensitive to prompt similarity', () => {
  const h1 = computeSimHash64('Swiss exhibition poster with bold geometric typography in red and black');
  const h2 = computeSimHash64('Swiss exhibition poster with bold geometric typography in red and black');
  const h3 = computeSimHash64('京都猫咖啡馆里的橘猫趴在抹茶拿铁旁打盹，温暖午后光线');
  assert.equal(h1, h2);
  assert.equal(h1.length, 16);
  assert.ok(hammingDistanceHex(h1, h3) > 8);
});

test('evaluateQualityGate enforces prompt presence, >=768px resolution, and NSFW blocklist', () => {
  assert.equal(
    evaluateQualityGate({
      promptText: 'Minimalist glass perfume bottle on travertine stone',
      width: 1024,
      height: 768,
      phash: '1234567890abcdef',
    }).passed,
    true,
  );

  const lowRes = evaluateQualityGate({
    promptText: 'Minimalist glass perfume bottle on travertine stone',
    width: 512,
    height: 512,
    phash: '1234567890abcdef',
  });
  assert.equal(lowRes.passed, false);
  assert.ok(lowRes.reasons.some((r) => r.includes('768px')));

  const noPrompt = evaluateQualityGate({
    promptText: 'short',
    width: 1024,
    height: 1024,
    phash: '1234567890abcdef',
  });
  assert.equal(noPrompt.passed, false);

  const nsfw = evaluateQualityGate({
    promptText: 'explicit gore scene in dark corridor',
    width: 1024,
    height: 1024,
    phash: '1234567890abcdef',
  });
  assert.equal(nsfw.passed, false);
});

test('checkDuplicate skips exact/near duplicates and marks visual-only matches as variants', () => {
  const existing = [mockCase({})];

  const exactDup = checkDuplicate(
    {
      promptText: existing[0].promptText,
      width: 1024,
      height: 1024,
      phash: existing[0].phash,
    },
    existing,
  );
  assert.equal(exactDup.action, 'skip');

  const visualVariant = checkDuplicate(
    {
      promptText: 'Completely different prompt describing neon cyberpunk rain architecture at midnight',
      width: 1024,
      height: 1024,
      phash: 'a5f0c3918b72e411', // 1 bit away (<= 6)
    },
    existing,
  );
  assert.equal(visualVariant.action, 'variant');
  assert.equal(visualVariant.variantOf, 'case-1');

  const fresh = checkDuplicate(
    {
      promptText: 'Brutalist concrete pavilion cantilevered over alpine lake at blue hour, 8k architectural render',
      width: 1920,
      height: 1080,
      phash: '0f0f0f0f0f0f0f0f',
    },
    existing,
  );
  assert.equal(fresh.action, 'accept');
});

test('parsePromptAnatomy classifies subject, scene, style, camera, lighting, and typography', () => {
  const segments = parsePromptAnatomy(
    'Amber glass perfume bottle, resting on a travertine plinth in a sunlit studio, Leica 35mm shallow depth of field, golden hour shadows, minimalist black typography label',
  );
  const summary = summarizeAnatomy(segments);
  assert.ok(summary.subject >= 1);
  assert.ok(summary.lighting >= 1 || summary.scene >= 1);
  assert.ok(summary.camera >= 1);
  assert.ok(summary.typography >= 1);
});

test('filterAndSortCases filters by bilingual query, category, model, and sorts by popularity', () => {
  const cases = [
    mockCase({ id: 'c1', categoryId: 4, model: 'nano-banana-3', views: 100, copies: 10 }),
    mockCase({
      id: 'c2',
      titleZh: '包豪斯瑞士海报',
      titleEn: 'Bauhaus Swiss Poster',
      promptText: 'Swiss exhibition poster with crisp typography',
      categoryId: 3,
      model: 'nano-banana-pro',
      styleTags: ['swiss', 'poster'],
      views: 900,
      copies: 250,
    }),
    mockCase({ id: 'c3', status: 'pending', categoryId: 3 }),
  ];

  const searchHit = filterAndSortCases(
    cases,
    {
      query: '猫咖啡',
      categorySlug: null,
      models: [],
      aspectRatios: [],
      resolutions: [],
      styleTags: [],
      sort: 'latest',
    },
    CATEGORIES,
  );
  assert.equal(searchHit.length, 1);
  assert.equal(searchHit[0].id, 'c1');

  const popular = filterAndSortCases(
    cases,
    {
      query: '',
      categorySlug: null,
      models: [],
      aspectRatios: [],
      resolutions: [],
      styleTags: [],
      sort: 'popular',
    },
    CATEGORIES,
  );
  assert.equal(popular.length, 2); // pending excluded
  assert.equal(popular[0].id, 'c2');
});

test('findSimilarCases ranks same-category and shared-tag cases highest', () => {
  const target = mockCase({ id: 't1', categoryId: 4, styleTags: ['gouache', 'kyoto'], phash: 'a5f0c3918b72e410' });
  const close = mockCase({ id: 'c-close', categoryId: 4, styleTags: ['gouache', 'kyoto'], phash: 'a5f0c3918b72e413' });
  const far = mockCase({ id: 'c-far', categoryId: 12, styleTags: ['cyberpunk'], phash: '0000000000000000', model: 'nano-banana-2.1' });

  const similar = findSimilarCases(target, [target, far, close], 2);
  assert.equal(similar[0].id, 'c-close');
});

test('computeCategoryDistribution flags categories above 40% share', () => {
  const cases = [
    mockCase({ id: '1', categoryId: 1 }),
    mockCase({ id: '2', categoryId: 1 }),
    mockCase({ id: '3', categoryId: 2 }),
  ];
  const dist = computeCategoryDistribution(cases, CATEGORIES);
  const cat1 = dist.find((d) => d.category.id === 1)!;
  const cat2 = dist.find((d) => d.category.id === 2)!;
  assert.equal(cat1.overweight, true);
  assert.equal(cat2.overweight, false);
});

test('hydrateCompactCase converts compact sharded catalog entries to full PromptCase', async () => {
  const { hydrateCompactCase } = await import('./catalogLoader');
  const hydrated = hydrateCompactCase({
    id: 'gh-00001',
    tZh: '苹果风格海报',
    tEn: 'Apple Style Poster',
    img: 'https://cdn.jsdelivr.net/gh/glidea/banana-prompt-quicker@main/images/apple.png',
    w: 1536,
    h: 2048,
    ar: '3:4',
    res: '4K',
    ph: 'a1b2c3d4e5f60718',
    p: 'Minimalist Apple product launch poster with crisp typography',
    lang: 'en',
    cat: 3,
    tags: ['poster', 'minimalist'],
    m: 'nano-banana-pro',
    st: 'github',
    sn: 'glidea/banana-prompt-quicker',
    su: 'https://github.com/glidea/banana-prompt-quicker',
    au: 'Official',
    q: 95,
    c2pa: 1,
    v: 1200,
    cp: 310,
    pub: '2026-12-09',
  });
  assert.equal(hydrated.id, 'gh-00001');
  assert.equal(hydrated.status, 'published');
  assert.equal(hydrated.hasC2pa, true);
  assert.equal(hydrated.source.siteName, 'glidea/banana-prompt-quicker');
  assert.equal(hydrated.categoryId, 3);

  // Regression guard: handle object-shaped { name, handle } author metadata from harvested shards
  const hydratedObjAuthor = hydrateCompactCase({
    id: 'gh-00002',
    tZh: '测试对象作者',
    tEn: 'Object Author Case',
    img: 'https://cdn.jsdelivr.net/gh/example/test.png',
    w: 1024,
    h: 1024,
    ar: '1:1',
    res: '2K',
    ph: 'a1b2c3d4e5f60719',
    p: 'Studio portrait test prompt',
    lang: 'en',
    cat: 1,
    tags: ['portrait'],
    m: 'nano-banana-3',
    st: 'github',
    sn: 'example/repo',
    su: 'https://github.com/example/repo',
    au: { name: 'Kuro Studio', handle: '@kuro' } as unknown as string,
    q: 94,
    c2pa: 1,
    v: 100,
    cp: 10,
    pub: '2026-12-09',
  });
  assert.equal(hydratedObjAuthor.source.author, 'Kuro Studio');
});

test('buildSeoMetadata sets bananagallery.art canonical, hreflang, /prompt/:id permalinks, noindex on /admin, and rich JSON-LD', async () => {
  const { buildSeoMetadata, buildRouteJsonLd, DEFAULT_SITE_URL } = await import('./seo');
  assert.equal(DEFAULT_SITE_URL, 'https://bananagallery.art');

  const homeMetaEn = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 15224,
    category: null,
    activeCase: null,
  });
  assert.equal(homeMetaEn.canonicalUrl, 'https://bananagallery.art/?lang=en');
  assert.equal(homeMetaEn.hreflangZh, 'https://bananagallery.art/');
  assert.equal(homeMetaEn.hreflangEn, 'https://bananagallery.art/?lang=en');
  assert.equal(homeMetaEn.hreflangDefault, 'https://bananagallery.art/');
  assert.ok(homeMetaEn.title.includes('15,224'));
  assert.ok(homeMetaEn.robots.includes('index, follow'));

  const homeMetaZh = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'zh',
    totalPublished: 15224,
    category: null,
    activeCase: null,
  });
  assert.equal(homeMetaZh.canonicalUrl, 'https://bananagallery.art/');
  assert.equal(homeMetaZh.hreflangZh, 'https://bananagallery.art/');
  assert.equal(homeMetaZh.hreflangEn, 'https://bananagallery.art/?lang=en');
  assert.equal(homeMetaZh.hreflangDefault, 'https://bananagallery.art/');

  const homeLd = buildRouteJsonLd({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 15224,
    category: null,
    activeCase: null,
  });
  assert.equal(homeLd?.['@type'], 'Dataset');

  const promptCase = mockCase({
    id: 'nb-2026-001',
    titleEn: '90s Shinjuku Rainy Alley Portrait',
    categoryId: 1,
    imageUrl: 'https://cdn.example.com/shinjuku.jpg',
  });
  const promptMeta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 15224,
    category: CATEGORIES[0],
    activeCase: promptCase,
  });
  assert.equal(promptMeta.canonicalUrl, 'https://bananagallery.art/prompt/nb-2026-001?lang=en');
  assert.equal(promptMeta.hreflangZh, 'https://bananagallery.art/prompt/nb-2026-001');
  assert.equal(promptMeta.hreflangEn, 'https://bananagallery.art/prompt/nb-2026-001?lang=en');
  assert.equal(promptMeta.ogType, 'article');
  assert.equal(promptMeta.ogImage, 'https://cdn.example.com/shinjuku.jpg');

  const promptLd = buildRouteJsonLd({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 15224,
    category: CATEGORIES[0],
    activeCase: promptCase,
  });
  assert.ok(promptLd && Array.isArray(promptLd['@graph']));
  assert.equal((promptLd['@graph'] as Array<Record<string, unknown>>)[0]['@type'], 'ImageObject');
  assert.equal((promptLd['@graph'] as Array<Record<string, unknown>>)[1]['@type'], 'BreadcrumbList');

  const adminMeta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'admin',
    lang: 'zh',
    totalPublished: 15224,
    category: null,
    activeCase: null,
  });
  assert.equal(adminMeta.robots, 'noindex, nofollow');

  const catLd = buildRouteJsonLd({
    origin: 'https://bananagallery.art',
    route: 'categories',
    lang: 'en',
    totalPublished: 15224,
    category: CATEGORIES[6], // 3d-rendering
    activeCase: null,
  });
  assert.ok(catLd && Array.isArray(catLd['@graph']));
});

test('isSafeHttpsUrl accepts valid https URLs and blocks javascript/data/http schemes', async () => {
  const { isSafeHttpsUrl } = await import('./adminAuth');
  assert.equal(isSafeHttpsUrl('https://bananagallery.art/og-cover.jpg'), true);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpsUrl('http://example.com/a.jpg'), false);
  assert.equal(isSafeHttpsUrl('not-a-url'), false);
});

test('computeAdminAnalytics aggregates model/resolution/language breakdowns and top prompts accurately', async () => {
  const { computeAdminAnalytics } = await import('./adminAnalytics');
  const sampleCases = [
    mockCase({ id: 'a1', model: 'nano-banana-3', resolution: '4K', promptLang: 'zh', views: 500, copies: 100, qualityScore: 98, hasC2pa: true }),
    mockCase({ id: 'a2', model: 'nano-banana-pro', resolution: '2K', promptLang: 'en', views: 200, copies: 20, qualityScore: 90, hasC2pa: true }),
    mockCase({ id: 'a3', model: 'nano-banana-2.1', resolution: '2K', promptLang: 'en', views: 300, copies: 10, qualityScore: 82, hasC2pa: false, status: 'pending' }),
  ];
  const sampleRuns = [
    {
      id: 'run-1',
      trigger: 'cold_start' as const,
      startedAt: '2026-12-09T07:35:00Z',
      durationSec: 18,
      casesNew: 15200,
      casesVariant: 0,
      casesDup: 27422,
      casesFiltered: 1200,
      successRate: 99.4,
      sourceStats: [],
      errorTop: [],
    },
  ];
  const summary = computeAdminAnalytics(sampleCases, sampleRuns);
  assert.equal(summary.totalCases, 3);
  assert.equal(summary.publishedCases, 2);
  assert.equal(summary.totalViews, 1000);
  assert.equal(summary.totalCopies, 130);
  assert.equal(summary.copyConversionPct, 13);
  assert.equal(summary.avgQualityScore, 90);
  assert.equal(summary.c2paVerifiedCount, 2);
  assert.equal(summary.topPrompts.length, 2); // pending excluded
  assert.equal(summary.topPrompts[0].id, 'a1');
  assert.equal(summary.syncSeries[0].accepted, 15200);
  assert.equal(summary.modelBreakdown.length, 3);
});

test('formatReadablePromptPreview converts JSON prompt templates and markdown into clean card prose', async () => {
  const { formatReadablePromptPreview } = await import('./promptPreview');

  const jsonPrompt = JSON.stringify({
    template_name: '新年城市天际线庆典',
    subject: 'Golden fireworks bursting over a neon harbor',
    lighting: 'Warm cinematic rim light',
    aspect_ratio: '16:9',
  });
  const parsed = formatReadablePromptPreview(jsonPrompt);
  assert.ok(!parsed.includes('{') && !parsed.includes('"template_name"'));
  assert.ok(parsed.includes('Golden fireworks'));
  assert.ok(parsed.includes('新年城市天际线庆典'));

  const truncatedJson = '{"template_name": "Cyberpunk Ramen Alley", "description": "Rain-slicked lantern street at midnight';
  const salvaged = formatReadablePromptPreview(truncatedJson);
  assert.ok(!salvaged.includes('{'));
  assert.ok(salvaged.includes('Cyberpunk Ramen Alley'));

  const fenced = '```text\nPrompt: Editorial 35mm film portrait in Shinjuku\n```';
  assert.equal(formatReadablePromptPreview(fenced), 'Editorial 35mm film portrait in Shinjuku');

  assert.equal(
    formatReadablePromptPreview(jsonPrompt, '中文精选概括：城市烟花庆典'),
    '中文精选概括：城市烟花庆典',
  );
});

test('getNextSlideIndex wraps circularly in both directions and handles empty collections', async () => {
  const { getNextSlideIndex } = await import('./heroThemes');
  assert.equal(getNextSlideIndex(0, 6, 1), 1);
  assert.equal(getNextSlideIndex(5, 6, 1), 0);
  assert.equal(getNextSlideIndex(0, 6, -1), 5);
  assert.equal(getNextSlideIndex(2, 6, -1), 1);
  assert.equal(getNextSlideIndex(0, 0, 1), 0);
});

test('buildThemeSlides resolves 6 curated themes with 4 unique non-overlapping artworks and excludes non-blockbuster technical screenshots', async () => {
  const { buildThemeSlides, CURATED_HERO_THEMES, isBlockbusterCandidate } = await import('./heroThemes');
  const pool: PromptCase[] = [
    mockCase({
      id: 'bad-excel',
      titleZh: '谷歌估值分析师 Excel 表格屏幕截图',
      titleEn: 'Google DCF Valuation Spreadsheet Screenshot',
      categoryId: 2,
      model: 'nano-banana-3',
      imageUrl: 'https://cdn.example.com/bad-excel.webp',
      qualityScore: 99,
      views: 99999,
    }),
    mockCase({
      id: 'bad-sprite',
      titleZh: '透明底像素精灵帧 + 同步声谱图',
      titleEn: 'Pixel Sprite Sheet & Spectrogram',
      categoryId: 3,
      model: 'nano-banana-3',
      imageUrl: 'https://cdn.example.com/bad-sprite.webp',
      qualityScore: 99,
      views: 99999,
    }),
  ];
  assert.equal(isBlockbusterCandidate(pool[0]), false);
  assert.equal(isBlockbusterCandidate(pool[1]), false);

  const catIds = [1, 2, 3, 7, 12, 4];
  let idx = 1;
  for (const catId of catIds) {
    for (let k = 0; k < 6; k++) {
      pool.push(
        mockCase({
          id: `hero-${idx}`,
          categoryId: catId,
          model: k < 2 ? 'nano-banana-3' : 'nano-banana-pro',
          imageUrl: `https://cdn.example.com/img-${idx}.webp`,
          qualityScore: 90 + (k % 8),
          views: 1000 + idx * 10,
        }),
      );
      idx += 1;
    }
  }

  const slides = buildThemeSlides(CURATED_HERO_THEMES, pool, 4);
  assert.equal(slides.length, 6);

  const seenIds = new Set<string>();
  const seenImgs = new Set<string>();
  for (const slide of slides) {
    assert.equal(slide.artworks.length, 4);
    for (const art of slide.artworks) {
      assert.notEqual(art.id, 'bad-excel');
      assert.notEqual(art.id, 'bad-sprite');
      assert.equal(seenIds.has(art.id), false);
      assert.equal(seenImgs.has(art.imageUrl || ''), false);
      seenIds.add(art.id);
      if (art.imageUrl) seenImgs.add(art.imageUrl);
    }
  }

  // Slide 0 is Nano Banana 3 Flagship: every resolved hero artwork must be nano-banana-3
  assert.ok(slides[0].artworks.every((a) => a.model === 'nano-banana-3'));
  // Slide 1 is Commercial Product Studio (categoryId 2)
  assert.ok(slides[1].artworks.every((a) => a.categoryId === 2));
  // Slide 3 is Architectural 3D & Dioramas (categoryId 7)
  assert.ok(slides[3].artworks.every((a) => a.categoryId === 7));
});

test('computeAnatomyComposition produces proportional percentages summing to 100%', async () => {
  const { computeAnatomyComposition } = await import('./promptAnatomy');
  const segs = parsePromptAnatomy(
    'Amber glass perfume bottle, resting on travertine stone in a sunlit studio, Leica 35mm shallow depth of field, golden hour shadows, minimalist black typography label',
  );
  const shares = computeAnatomyComposition(segs);
  assert.ok(shares.length >= 3);
  const totalPct = shares.reduce((sum, s) => sum + s.percent, 0);
  assert.equal(totalPct, 100);
  assert.deepEqual(computeAnatomyComposition([]), []);
});

test('buildProvenancePipelineStages outputs 4 structured stages with live catalog counts', async () => {
  const { buildProvenancePipelineStages } = await import('./provenancePipeline');
  const stages = buildProvenancePipelineStages(35224, 15701);
  assert.equal(stages.length, 4);
  assert.deepEqual(
    stages.map((s) => s.id),
    ['harvest', 'dedup', 'curate', 'deliver'],
  );
  assert.equal(stages[3].metrics[0].value, '35,224');
  assert.equal(stages[2].metrics[1].value, '15,701+');
});

test('computePavilionSlots computes grounded, finite transforms across rotunda, helix, and atelier modes', async () => {
  const {
    computePavilionSlots,
    computeArtworkFocusTarget,
    computeCameraPresetTarget,
    dampNumber,
  } = await import('./pavilionMath');

  for (const mode of ['rotunda', 'helix', 'atelier'] as const) {
    const slots = computePavilionSlots(mode, 6);
    assert.equal(slots.length, 6);
    for (const slot of slots) {
      assert.ok(Number.isFinite(slot.position.x));
      assert.ok(Number.isFinite(slot.position.y));
      assert.ok(Number.isFinite(slot.position.z));
      assert.ok(slot.position.y >= 0);
      assert.ok(Number.isFinite(slot.rotationY));
      const focus = computeArtworkFocusTarget(slot);
      const dist = Math.hypot(
        focus.position.x - slot.position.x,
        focus.position.z - slot.position.z,
      );
      assert.ok(dist > 4.0 && dist < 5.5, `Expected curator viewing distance ~4.65, got ${dist}`);
    }
    const overview = computeCameraPresetTarget(mode, 'overview');
    assert.ok(overview.position.y > 2.5);
  }

  // Exponential damping converges monotonically toward target
  const step1 = dampNumber(0, 10, 6, 0.05);
  const step2 = dampNumber(step1, 10, 6, 0.05);
  assert.ok(step1 > 0 && step2 > step1 && step2 < 10);
});

test('computeSculptureLayerOffsets expands all 10 sculpture parts monotonically while keeping plinth grounded', async () => {
  const { computeSculptureLayerOffsets } = await import('./pavilionMath');
  const closed = computeSculptureLayerOffsets(0);
  const exploded = computeSculptureLayerOffsets(1);
  assert.equal(closed.plinthY, 0);
  assert.equal(exploded.plinthY, 0);
  assert.ok(exploded.collarY > closed.collarY);
  assert.ok(exploded.ribsY > closed.ribsY);
  assert.ok(exploded.prismY > closed.prismY);
  assert.ok(exploded.finialY > exploded.crownY);
  assert.ok(exploded.crownY > exploded.coreHaloY);
});

test('buildSeoMetadata & buildRoutePath support the /videos gallery route', async () => {
  const { buildRoutePath, buildSeoMetadata } = await import('./seo');
  assert.equal(buildRoutePath('videos', null), '/videos');
  const meta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'videos',
    lang: 'en',
    totalPublished: 35224,
    category: null,
    activeCase: null,
  });
  assert.equal(meta.canonicalUrl, 'https://bananagallery.art/videos?lang=en');
  assert.equal(meta.hreflangZh, 'https://bananagallery.art/videos');
  assert.ok(meta.title.includes('Video Gallery'));
  assert.ok(meta.robots.includes('index, follow'));
});

test('video catalog helpers keep owner files on /videos/own and reject minor-coded or blocked records', async () => {
  const {
    ownVideoSrc,
    isVideoRecordPublishable,
    sanitizeExternalVideoUrl,
    paginateItems,
    pageCount,
  } = await import('./videoCatalog');
  assert.equal(ownVideoSrc('v02.mp4'), '/videos/own/v02.mp4');
  assert.equal(ownVideoSrc('g09_雪夜窗边_特写.mp4'), `/videos/own/${encodeURIComponent('g09_雪夜窗边_特写.mp4')}`);
  assert.equal(sanitizeExternalVideoUrl(null), null);
  assert.equal(sanitizeExternalVideoUrl('https://video.example/a.mp4'), 'https://video.example/a.mp4');
  assert.equal(sanitizeExternalVideoUrl('javascript:alert(1)'), null);
  assert.equal(isVideoRecordPublishable({ id: 'ok', title: 'Adult portrait', prompt: 'A 27-year-old woman walking in a garden' }), true);
  assert.equal(isVideoRecordPublishable({ id: 'minor', title: 'Schoolgirl commute', prompt: 'Anime schoolgirl morning commute' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'child', title: 'Family dinner', prompt: 'A six-year-old girl sits at the table' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'age-zh', title: 'Pastoral short', prompt: '8 岁女孩小满在树下捡到一朵云' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'school', title: 'High school hallway', prompt: 'A young student walks through a high-school hallway' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'undress', title: 'Pajama change', prompt: '巨手把睡衣整件脱掉，露出抹胸背心' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'baby', title: 'Clinic day', prompt: "Father panics during baby's vaccination" }), false);
  assert.equal(isVideoRecordPublishable({ id: 'dragon', title: 'Pet dragon', prompt: 'Her pet baby dragon cooks a roast' }), true);
  assert.equal(isVideoRecordPublishable({ id: 'school-uniform', title: 'Restroom fight', prompt: 'Four young men wearing coordinated school uniforms' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'school-girl', title: 'Bicycle ride', prompt: 'A cute elementary school girl rides past a shop while an off-screen adult interviews her' }), false);
  assert.equal(isVideoRecordPublishable({ id: 'nsfw', title: 'Blocked', prompt: 'explicit nude scene' }), false);
  assert.deepEqual(paginateItems(['a', 'b', 'c', 'd'], 2, 2), ['c', 'd']);
  assert.equal(pageCount(58, 12), 5);
});

test('buildSeoMetadata & buildRoutePath support the /3d architectural pavilion route', async () => {
  const { buildRoutePath, buildSeoMetadata } = await import('./seo');
  assert.equal(buildRoutePath('pavilion', null), '/3d');
  const meta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'pavilion',
    lang: 'en',
    totalPublished: 35224,
    category: null,
    activeCase: null,
  });
  assert.equal(meta.canonicalUrl, 'https://bananagallery.art/3d?lang=en');
  assert.equal(meta.hreflangZh, 'https://bananagallery.art/3d');
  assert.ok(meta.title.includes('3D Architectural Pavilion'));
  assert.ok(meta.robots.includes('index, follow'));
});

test('rankThemesForVisitor & recordTasteSignal deliver unique per-visitor ordering and lift interacted themes', async () => {
  const { CURATED_HERO_THEMES } = await import('./heroThemes');
  const { createDefaultTasteProfile, rankThemesForVisitor, recordTasteSignal } = await import(
    './personalization'
  );

  const visitorA = createDefaultTasteProfile(10001);
  const visitorB = createDefaultTasteProfile(999983);
  const orderA = rankThemesForVisitor(CURATED_HERO_THEMES, visitorA, 0).map((t) => t.id);
  const orderB = rankThemesForVisitor(CURATED_HERO_THEMES, visitorB, 0).map((t) => t.id);
  assert.equal(orderA.length, CURATED_HERO_THEMES.length);
  assert.notDeepEqual(orderA, orderB);

  let boosted = visitorA;
  for (let i = 0; i < 4; i++) {
    boosted = recordTasteSignal(boosted, {
      themeId: 'scifi-fantasy',
      categoryId: 12,
      caseId: `sci-${i}`,
      weight: 6,
    });
  }
  const boostedOrder = rankThemesForVisitor(CURATED_HERO_THEMES, boosted, 0);
  assert.equal(boostedOrder[0].id, 'scifi-fantasy');
  assert.equal(boosted.recentCaseIds[0], 'sci-3');
});

test('buildPersonalizedThemeSlides rotates fresh artworks across waves while preserving uniqueness', async () => {
  const { CURATED_HERO_THEMES } = await import('./heroThemes');
  const { buildPersonalizedThemeSlides, createDefaultTasteProfile } = await import(
    './personalization'
  );

  const pool: PromptCase[] = [];
  const catIds = [1, 2, 3, 7, 12, 4];
  let idx = 1;
  for (const catId of catIds) {
    for (let k = 0; k < 12; k++) {
      pool.push(
        mockCase({
          id: `pers-${idx}`,
          categoryId: catId,
          model: k < 4 ? 'nano-banana-3' : 'nano-banana-pro',
          imageUrl: `https://cdn.example.com/pers-${idx}.webp`,
          qualityScore: 88 + (k % 10),
          views: 1200 + idx,
        }),
      );
      idx += 1;
    }
  }

  const profile = createDefaultTasteProfile(424242);
  const wave0 = buildPersonalizedThemeSlides(CURATED_HERO_THEMES, pool, profile, 0, 4);
  const wave1 = buildPersonalizedThemeSlides(CURATED_HERO_THEMES, pool, profile, 1, 4);

  assert.equal(wave0.length, 6);
  assert.equal(wave1.length, 6);

  const wave0Ids = new Set(wave0.flatMap((s) => s.artworks.map((a) => a.id)));
  const wave1Ids = new Set(wave1.flatMap((s) => s.artworks.map((a) => a.id)));
  assert.equal(wave0Ids.size, 24);
  assert.equal(wave1Ids.size, 24);

  // Wave 1 must surface genuinely new artworks compared to Wave 0
  let diffCount = 0;
  for (const id of wave1Ids) {
    if (!wave0Ids.has(id)) diffCount += 1;
  }
  assert.ok(diffCount >= 12, `Expected wave 1 to introduce fresh artworks, got diff=${diffCount}`);
});

test('selectPavilionWaveCases & formatCountdownMMSS support theme switching and 2-minute exhibition waves', async () => {
  const {
    PAVILION_ROTATION_SECONDS,
    createDefaultTasteProfile,
    formatCountdownMMSS,
    selectPavilionWaveCases,
  } = await import('./personalization');

  assert.equal(PAVILION_ROTATION_SECONDS, 120);
  assert.equal(formatCountdownMMSS(120), '02:00');
  assert.equal(formatCountdownMMSS(65), '01:05');
  assert.equal(formatCountdownMMSS(0), '00:00');

  const pool: PromptCase[] = [];
  for (let i = 1; i <= 18; i++) {
    pool.push(
      mockCase({
        id: `poster-${i}`,
        categoryId: 3,
        model: 'nano-banana-3',
        imageUrl: `https://cdn.example.com/poster-${i}.webp`,
        qualityScore: 92,
      }),
    );
  }
  for (let i = 1; i <= 12; i++) {
    pool.push(
      mockCase({
        id: `product-${i}`,
        categoryId: 2,
        model: 'nano-banana-pro',
        imageUrl: `https://cdn.example.com/product-${i}.webp`,
        qualityScore: 91,
      }),
    );
  }

  const profile = createDefaultTasteProfile(7777);
  const postersWave0 = selectPavilionWaveCases(pool, 'posters-layout', profile, 0, 6);
  const postersWave1 = selectPavilionWaveCases(pool, 'posters-layout', profile, 1, 6);

  assert.equal(postersWave0.length, 6);
  assert.equal(postersWave1.length, 6);
  assert.ok(postersWave0.every((c) => c.categoryId === 3));
  assert.ok(postersWave1.every((c) => c.categoryId === 3));
  assert.notDeepEqual(
    postersWave0.map((c) => c.id),
    postersWave1.map((c) => c.id),
  );
});

test('validateEmail accepts clean addresses and blocks malformed or disposable domains', async () => {
  const { validateEmail } = await import('./growthLogic');
  assert.deepEqual(validateEmail('  Creator@Studio.Design  '), {
    valid: true,
    normalized: 'creator@studio.design',
  });
  assert.equal(validateEmail('not-an-email').reason, 'invalid_format');
  assert.equal(validateEmail('test@mailinator.com').reason, 'disposable_domain');
  assert.equal(validateEmail('anon@tempmail.com').reason, 'disposable_domain');
});

test('formatPromptsAsCsv emits UTF-8 BOM, escapes RFC 4180 cells, and neutralizes formula injection', async () => {
  const { formatPromptsAsCsv } = await import('./growthLogic');
  const csv = formatPromptsAsCsv([
    {
      id: 'nb-2026-001',
      titleZh: '新宿雨夜, "胶片" 人像',
      titleEn: '=HYPERLINK("http://evil.test","click")',
      model: 'nano-banana-3',
      aspectRatio: '3:4',
      resolution: '4K',
      promptText: 'Line 1\nLine 2',
      imageUrl: 'https://bananagallery.art/images/case_portrait_tokyo_1796776314367.jpg',
    },
  ]);
  assert.ok(csv.startsWith('\uFEFFid,title_zh,title_en'));
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil.test"",""click"")"'));
  assert.ok(csv.includes('"新宿雨夜, ""胶片"" 人像"'));
  assert.ok(csv.includes('"Line 1\nLine 2"'));
});

test('getPlanEntitlements and buildSocialShareUrls enforce plan limits and valid share URLs', async () => {
  const { getPlanEntitlements, buildSocialShareUrls } = await import('./growthLogic');
  assert.equal(getPlanEntitlements('free').canBatchExport, false);
  assert.equal(getPlanEntitlements('free').maxBookmarks, 50);
  assert.equal(getPlanEntitlements('pro').canBatchExport, true);
  assert.equal(getPlanEntitlements('pro').maxBookmarks, null);
  assert.equal(getPlanEntitlements('studio').apiMonthlyQuota, 10000);

  const share = buildSocialShareUrls(
    'nb-2026-001',
    'Shinjuku Flash Portrait',
    '/images/case_portrait_tokyo_1796776314367.jpg',
  );
  assert.equal(share.permalink, 'https://bananagallery.art/prompt/nb-2026-001');
  assert.ok(share.xUrl.includes('twitter.com/intent/tweet'));
  assert.ok(share.pinterestUrl.includes('pinterest.com/pin/create/button'));
  assert.ok(share.weiboUrl.includes('service.weibo.com/share'));
});

test('SEO v2 routes (/pricing, /login, /account) and CreativeWork+HowTo+Dataset license JSON-LD', async () => {
  const { buildRoutePath, buildSeoMetadata, buildRouteJsonLd } = await import('./seo');
  assert.equal(buildRoutePath('pricing', null), '/pricing');
  assert.equal(buildRoutePath('login', null), '/login');
  assert.equal(buildRoutePath('account', null), '/account');

  const pricingMeta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'pricing',
    lang: 'en',
    totalPublished: 35224,
    category: null,
    activeCase: null,
  });
  assert.ok(pricingMeta.title.includes('Pricing'));
  assert.ok(pricingMeta.robots.includes('index, follow'));

  const loginMeta = buildSeoMetadata({
    origin: 'https://bananagallery.art',
    route: 'login',
    lang: 'zh',
    totalPublished: 35224,
    category: null,
    activeCase: null,
  });
  assert.equal(loginMeta.robots, 'noindex, nofollow');

  const homeLd = buildRouteJsonLd({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 35224,
    category: null,
    activeCase: null,
  });
  assert.equal(homeLd?.license, 'https://creativecommons.org/licenses/by/4.0/');
  assert.ok(Array.isArray(homeLd?.variableMeasured));

  const promptLd = buildRouteJsonLd({
    origin: 'https://bananagallery.art',
    route: 'explore',
    lang: 'en',
    totalPublished: 35224,
    category: CATEGORIES[0],
    activeCase: mockCase({ id: 'nb-2026-001' }),
  });
  const graphTypes = (promptLd?.['@graph'] as Array<{ '@type': string }>).map((n) => n['@type']);
  assert.ok(graphTypes.includes('ImageObject'));
  assert.ok(graphTypes.includes('CreativeWork'));
  assert.ok(graphTypes.includes('HowTo'));
  assert.ok(graphTypes.includes('BreadcrumbList'));
});

test('classifyPromptContent distinguishes ready prompts, variable templates, valid JSON, and malformed JSON', async () => {
  const { classifyPromptContent, fillPromptPlaceholders, auditPromptQuality } = await import(
    './promptContent'
  );

  const ready = classifyPromptContent(
    'Editorial 35mm film portrait in Shinjuku rainy alley, neon reflections on wet asphalt, Kodak Portra 400.',
  );
  assert.equal(ready.contentType, 'ready_prompt');
  assert.equal(ready.placeholders.length, 0);

  const tpl = classifyPromptContent(
    'Luxury perfume bottle for [BRAND NAME] placed on {{material}} stone, soft rim light in <MOOD> tones.',
  );
  assert.equal(tpl.contentType, 'template');
  assert.equal(tpl.placeholders.length, 3);
  assert.equal(tpl.placeholders[0], '[BRAND NAME]');
  assert.equal(tpl.placeholders[1], '{{material}}');
  assert.equal(tpl.placeholders[2], '<MOOD>');

  const filled = fillPromptPlaceholders(
    'Luxury bottle for [BRAND NAME]\nMaterial: {{material}}',
    { '[BRAND NAME]': 'SOLARIS', '{{material}}': 'travertine marble' },
  );
  assert.equal(filled.text, 'Luxury bottle for SOLARIS\nMaterial: travertine marble');
  assert.equal(filled.filledCount, 2);

  const validJson = classifyPromptContent('{"subject":"amber bottle","lighting":"golden hour"}');
  assert.equal(validJson.contentType, 'structured_prompt');
  assert.equal(validJson.jsonValid, true);
  assert.ok(validJson.formattedJson?.includes('"subject": "amber bottle"'));

  const badJson = classifyPromptContent('{"subject":"amber bottle", "lighting": }');
  assert.equal(badJson.contentType, 'structured_prompt');
  assert.equal(badJson.jsonValid, false);

  const audit = auditPromptQuality({
    promptText: '<div>hi</div>',
    author: '',
    sourceUrl: 'https://github.com/example/repo',
  });
  assert.equal(audit.emptyOrTooShort, true);
  assert.equal(audit.hasRawHtml, true);
  assert.equal(audit.missingAuthor, true);
  assert.equal(audit.missingSourceUrl, false);
});

test('filterAndSortCases filters accurately by contentType (ready_prompt, template, structured_prompt)', () => {
  const cases = [
    mockCase({ id: 'r1', promptText: 'Clean minimalist ceramic vase on sunlit oak table, 50mm macro' }),
    mockCase({ id: 't1', promptText: 'Minimalist poster for [BRAND NAME] featuring {{product}} hero shot' }),
    mockCase({ id: 'j1', promptText: '{"scene":"cyberpunk alley","camera":"35mm anamorphic"}' }),
  ];

  const onlyTemplates = filterAndSortCases(
    cases,
    {
      query: '',
      categorySlug: null,
      models: [],
      aspectRatios: [],
      resolutions: [],
      styleTags: [],
      contentType: 'template',
      sort: 'latest',
    },
    CATEGORIES,
  );
  assert.deepEqual(
    onlyTemplates.map((c) => c.id),
    ['t1'],
  );

  const onlyJson = filterAndSortCases(
    cases,
    {
      query: '',
      categorySlug: null,
      models: [],
      aspectRatios: [],
      resolutions: [],
      styleTags: [],
      contentType: 'structured_prompt',
      sort: 'latest',
    },
    CATEGORIES,
  );
  assert.deepEqual(
    onlyJson.map((c) => c.id),
    ['j1'],
  );
});

test('resolveServerEntitlements, isSafePublicHttpsUrl, and Creem entitlement mapping enforce server-side billing & SSRF rules', async () => {
  const { resolveServerEntitlements, isSafePublicHttpsUrl } = await import('./entitlements');
  const { mapCreemEventToEntitlement, verifyCreemWebhookSignature, hmacSha256Hex } = await import(
    './creemBilling'
  );

  const nowMs = Date.parse('2026-06-01T00:00:00Z');
  const activePro = resolveServerEntitlements({
    plan: 'pro',
    planExpiresAt: '2026-07-01T00:00:00Z',
    nowMs,
  });
  assert.equal(activePro.effectivePlan, 'pro');
  assert.equal(activePro.status, 'active');
  assert.equal(activePro.canBatchExport, true);

  const expiredPro = resolveServerEntitlements({
    plan: 'pro',
    planExpiresAt: '2026-05-01T00:00:00Z',
    nowMs,
  });
  assert.equal(expiredPro.effectivePlan, 'free');
  assert.equal(expiredPro.status, 'expired');
  assert.equal(expiredPro.canBatchExport, false);

  const activeStudio = resolveServerEntitlements({
    plan: 'studio',
    planExpiresAt: null,
    nowMs,
  });
  assert.equal(activeStudio.effectivePlan, 'studio');
  assert.equal(activeStudio.canManageApiKeys, true);
  assert.equal(activeStudio.monthlyApiQuota, 10000);

  // SSRF protection on public HTTPS URLs
  assert.equal(isSafePublicHttpsUrl('https://github.com/example/repo'), true);
  assert.equal(isSafePublicHttpsUrl('http://github.com/example/repo'), false);
  assert.equal(isSafePublicHttpsUrl('https://localhost/admin'), false);
  assert.equal(isSafePublicHttpsUrl('https://127.0.0.1/internal'), false);
  assert.equal(isSafePublicHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePublicHttpsUrl('https://10.0.0.1/secret'), false);
  assert.equal(isSafePublicHttpsUrl('https://192.168.1.5/router'), false);
  assert.equal(isSafePublicHttpsUrl('javascript:alert(1)'), false);

  const completed = mapCreemEventToEntitlement({
    eventType: 'checkout.completed',
    plan: 'studio',
    nowMs,
  });
  assert.equal(completed.shouldUpdate, true);
  assert.equal(completed.plan, 'studio');
  assert.equal(completed.status, 'active');

  const pack = mapCreemEventToEntitlement({
    eventType: 'checkout.completed',
    plan: 'prompt_pack',
    nowMs,
  });
  assert.equal(pack.grantPromptPack, true);
  assert.equal(pack.kind, 'prompt_pack');

  const paid = mapCreemEventToEntitlement({
    eventType: 'subscription.paid',
    plan: 'pro',
    periodEndIso: '2026-07-01T00:00:00Z',
    nowMs,
  });
  assert.equal(paid.plan, 'pro');
  assert.equal(paid.status, 'active');

  const canceled = mapCreemEventToEntitlement({
    eventType: 'subscription.canceled',
    plan: 'pro',
    periodEndIso: '2026-07-01T00:00:00Z',
    nowMs,
  });
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.plan, 'pro');

  const expired = mapCreemEventToEntitlement({
    eventType: 'subscription.expired',
    nowMs,
  });
  assert.equal(expired.plan, 'free');
  assert.equal(expired.status, 'expired');

  const refunded = mapCreemEventToEntitlement({
    eventType: 'refund.created',
    plan: 'pro',
    nowMs,
  });
  assert.equal(refunded.plan, 'free');
  assert.equal(refunded.status, 'canceled');

  const rawBody = '{"id":"evt_test","eventType":"checkout.completed"}';
  const secret = 'whsec_test_creem';
  const signature = await hmacSha256Hex(secret, rawBody);
  assert.equal(await verifyCreemWebhookSignature(rawBody, signature, secret), true);
  assert.equal(await verifyCreemWebhookSignature(rawBody, 'deadbeef', secret), false);
  assert.equal(await verifyCreemWebhookSignature(rawBody, null, secret), false);
});

test('SEO canonical URLs lock to https://bananagallery.art and legal routes resolve', async () => {
  const { buildRoutePath, buildSeoMetadata } = await import('./seo');
  assert.equal(buildRoutePath('terms', null), '/terms');
  assert.equal(buildRoutePath('privacy', null), '/privacy');
  assert.equal(buildRoutePath('aup', null), '/aup');

  const termsMeta = buildSeoMetadata({
    origin: 'https://bananagallery.site',
    route: 'terms',
    lang: 'en',
    totalPublished: 80224,
    category: null,
    activeCase: null,
  });
  assert.equal(termsMeta.canonicalUrl, 'https://bananagallery.art/terms?lang=en');
  assert.ok(termsMeta.title.includes('Terms of Service'));
  assert.ok(termsMeta.description.includes('refund'));

  const privacyMeta = buildSeoMetadata({
    origin: 'https://nanobananagallery.com',
    route: 'privacy',
    lang: 'zh',
    totalPublished: 80224,
    category: null,
    activeCase: null,
  });
  assert.equal(privacyMeta.canonicalUrl, 'https://bananagallery.art/privacy');
  assert.ok(privacyMeta.description.includes('Creem'));
});

test('catalog-manifest.json and catalog-audit-report.json reconcile exact 80,160 single-source counts after NSFW purge', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const manifestPath = path.resolve(process.cwd(), 'public/data/catalog-manifest.json');
  const auditPath = path.resolve(process.cwd(), 'public/data/catalog-audit-report.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));

  assert.equal(manifest.metrics.total_prompts, 80160);
  assert.equal(manifest.metrics.published_prompts, 80160);
  assert.equal(manifest.metrics.indexable_prompts, 80160);
  assert.equal(manifest.metrics.verified_detail_pages, 80160);
  assert.equal(manifest.metrics.suppressed_prompts, 0);
  assert.equal(manifest.shards.length, 81);
  assert.ok(manifest.modelCounts['nano-banana-3'] >= 54248);
  assert.equal(audit.categoryIntegrity.matchesPublishedPrompts, true);
  assert.equal(audit.categoryIntegrity.categorySum, 80160);
  assert.ok(audit.contentTypeCounts.ready_prompt > 0);
  assert.ok(audit.contentTypeCounts.template > 0);
  assert.ok(audit.contentTypeCounts.structured_prompt > 0);
});

test('resolveSiteBrand still recognizes mirror hosts, while SEO canonicals lock exclusively to https://bananagallery.art', async () => {
  const { resolveSiteBrand } = await import('./siteBrand');
  const { buildSeoMetadata, buildRouteJsonLd } = await import('./seo');
  const { buildSocialShareUrls, formatPromptsAsCsv } = await import('./growthLogic');

  assert.deepEqual(resolveSiteBrand('https://bananagallery.art'), {
    brandName: 'BananaGallery.art',
    brandStem: 'BananaGallery',
    brandTld: '.art',
    domain: 'bananagallery.art',
    origin: 'https://bananagallery.art',
  });
  assert.deepEqual(resolveSiteBrand('https://www.bananagallery.site'), {
    brandName: 'BananaGallery.site',
    brandStem: 'BananaGallery',
    brandTld: '.site',
    domain: 'bananagallery.site',
    origin: 'https://bananagallery.site',
  });
  assert.deepEqual(resolveSiteBrand('bananagallery.cn'), {
    brandName: 'BananaGallery.cn',
    brandStem: 'BananaGallery',
    brandTld: '.cn',
    domain: 'bananagallery.cn',
    origin: 'https://bananagallery.cn',
  });
  assert.deepEqual(resolveSiteBrand('https://nanobananagallery.com'), {
    brandName: 'NanoBananaGallery.com',
    brandStem: 'NanoBananaGallery',
    brandTld: '.com',
    domain: 'nanobananagallery.com',
    origin: 'https://nanobananagallery.com',
  });
  assert.equal(resolveSiteBrand('http://localhost:3000').brandName, 'BananaGallery');
  assert.equal(resolveSiteBrand('https://nanobanana-gallery-dxo.pages.dev').brandTld, '');
  assert.deepEqual(resolveSiteBrand('https://promptvault.io'), {
    brandName: 'promptvault.io',
    brandStem: 'promptvault',
    brandTld: '.io',
    domain: 'promptvault.io',
    origin: 'https://promptvault.io',
  });

  // Canonical SEO, OG, and JSON-LD URLs lock to the exclusive primary domain.
  for (const origin of [
    'https://bananagallery.site',
    'https://bananagallery.cn',
    'https://nanobananagallery.com',
  ] as const) {
    const seoHome = buildSeoMetadata({
      origin,
      route: 'explore',
      lang: 'zh',
      totalPublished: 60224,
      category: null,
      activeCase: null,
    });
    assert.ok(seoHome.title.includes('BananaGallery.art'));
    assert.equal(seoHome.canonicalUrl, 'https://bananagallery.art/');
    assert.equal(seoHome.hreflangZh, 'https://bananagallery.art/');

    const seoAbout = buildSeoMetadata({
      origin,
      route: 'about',
      lang: 'en',
      totalPublished: 60224,
      category: null,
      activeCase: null,
    });
    assert.ok(seoAbout.description.includes('BananaGallery.art'));
    assert.equal(seoAbout.canonicalUrl, 'https://bananagallery.art/about?lang=en');

    const ld = buildRouteJsonLd({
      origin,
      route: 'explore',
      lang: 'en',
      totalPublished: 60224,
      category: null,
      activeCase: null,
    });
    const ldJson = JSON.stringify(ld);
    assert.ok(ldJson.includes('BananaGallery.art'));
    assert.ok(ldJson.includes('https://bananagallery.art/'));
    assert.ok(!ldJson.includes('bananagallery.site'));
    assert.ok(!ldJson.includes('bananagallery.cn'));
    assert.ok(!ldJson.includes('nanobananagallery.com'));

    const share = buildSocialShareUrls('nb-2026-001', 'Test Prompt', undefined, 'https://bananagallery.art');
    assert.equal(share.permalink, 'https://bananagallery.art/prompt/nb-2026-001');

    const csv = formatPromptsAsCsv(
      [mockCase({ id: 'nb-2026-001', imageUrl: undefined })],
      'https://bananagallery.art',
    );
    assert.ok(csv.includes('https://bananagallery.art/prompt/nb-2026-001'));
  }
});

test('PWA pure helpers classify platforms, enforce install banner cooldowns, and preserve offline bookmark snapshots', async () => {
  const {
    detectPwaPlatform,
    shouldShowInstallBanner,
    mergeOfflineBookmarkSnapshots,
    getDynamicThemeColor,
  } = await import('./pwa');

  // Platform classification
  assert.equal(detectPwaPlatform('Mozilla/5.0 Chrome/120', true, true), 'installed');
  assert.equal(detectPwaPlatform('Mozilla/5.0 Chrome/120', false, true), 'native_prompt');
  assert.equal(
    detectPwaPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', false, false),
    'ios_safari',
  );
  assert.equal(detectPwaPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/130', false, false), 'browser_guide');

  // Install banner visibility & 7-day dismiss cooldown
  const now = Date.parse('2026-12-11T12:00:00Z');
  assert.equal(shouldShowInstallBanner({ isInstalled: true, dismissedAt: null, nowMs: now }), false);
  assert.equal(shouldShowInstallBanner({ isInstalled: false, dismissedAt: null, nowMs: now }), true);
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      dismissedAt: now - 3 * 24 * 60 * 60 * 1000,
      nowMs: now,
    }),
    false,
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      dismissedAt: now - 8 * 24 * 60 * 60 * 1000,
      nowMs: now,
    }),
    true,
  );

  // Offline bookmark snapshots preserve cached entries not loaded from network & prune unsaved items
  const cachedOfflineItem = mockCase({ id: 'offline-saved-99', titleEn: 'Offline Cached Prompt' });
  const freshLoadedItem = mockCase({ id: 'fresh-saved-1', titleEn: 'Fresh Loaded Prompt' });
  const obsoleteItem = mockCase({ id: 'unsaved-old', titleEn: 'Unsaved Prompt' });

  const merged = mergeOfflineBookmarkSnapshots(
    {
      'offline-saved-99': cachedOfflineItem,
      'unsaved-old': obsoleteItem,
    },
    ['offline-saved-99', 'fresh-saved-1'],
    [freshLoadedItem],
  );
  assert.deepEqual(Object.keys(merged).sort(), ['fresh-saved-1', 'offline-saved-99']);
  assert.equal(merged['offline-saved-99'].titleEn, 'Offline Cached Prompt');
  assert.equal(merged['fresh-saved-1'].titleEn, 'Fresh Loaded Prompt');
  assert.equal(merged['unsaved-old'], undefined);

  // Dynamic status-bar theme-color
  assert.equal(getDynamicThemeColor('light'), '#FAF9F6');
  assert.equal(getDynamicThemeColor('dark'), '#08080A');
});

test('resolveShardNameFromIndex maps 100% of all 80,136 harvested prompt IDs in id-to-shard.json to their exact shard and returns null for unknown IDs', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { resolveShardNameFromIndex } = await import('./catalogLoader');

  const indexPath = path.resolve(process.cwd(), 'public/data/id-to-shard.json');
  const manifestPath = path.resolve(process.cwd(), 'public/data/catalog-manifest.json');
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.ok(fs.statSync(indexPath).size < 25 * 1024, 'id-to-shard.json must stay compact (<25 KB)');
  assert.equal(index.shards.length, manifest.shards.length);

  let verifiedCount = 0;
  for (const shardName of manifest.shards as string[]) {
    const rows = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/data', shardName), 'utf8'),
    ) as Array<{ id: string }>;
    for (const row of rows) {
      const resolved = resolveShardNameFromIndex(index, row.id);
      assert.equal(resolved, shardName, `Expected ${row.id} -> ${shardName}, got ${resolved}`);
      verifiedCount += 1;
    }
  }
  assert.equal(verifiedCount, 80136);

  // Spot-check deep prompts & brand-new 80K NB3 prompts
  assert.ok(resolveShardNameFromIndex(index, 'gh-12188'));
  assert.ok(resolveShardNameFromIndex(index, 'gh-50201'));
  assert.ok(resolveShardNameFromIndex(index, 'gh-70200'));
  assert.ok(resolveShardNameFromIndex(index, 'gh-80200'));

  // Unknown / malformed IDs must return null
  assert.equal(resolveShardNameFromIndex(index, 'does-not-exist-999'), null);
  assert.equal(resolveShardNameFromIndex(index, 'gh-999999'), null);
  assert.equal(resolveShardNameFromIndex(index, 'gh-000001'), null);
  assert.equal(resolveShardNameFromIndex(index, ''), null);

  // Removed NSFW permalinks must not resolve to a shard
  assert.equal(resolveShardNameFromIndex(index, 'gh-01020'), null);
  assert.equal(resolveShardNameFromIndex(index, 'gh-01027'), null);
  assert.equal(resolveShardNameFromIndex(index, 'gh-54467'), null);
});

test('subscriptionLogic normalizes topics/cadence, evaluates daily & weekly schedules, selects topic prompts, and escapes email HTML safely', async () => {
  const {
    normalizeSubscriptionTopics,
    normalizeSubscriptionFrequency,
    formatTopicLabels,
    isSubscriberDueForDigest,
    selectDigestPromptsForTopics,
    buildDigestEmailContent,
  } = await import('./subscriptionLogic');

  assert.deepEqual(normalizeSubscriptionTopics(['3d-rendering', 'posters-layout', 'invalid-slug']), [
    '3d-rendering',
    'posters-layout',
  ]);
  assert.deepEqual(normalizeSubscriptionTopics(['all', '3d-rendering']), ['all']);
  assert.deepEqual(normalizeSubscriptionTopics([]), ['all']);
  assert.equal(normalizeSubscriptionFrequency('daily'), 'daily');
  assert.equal(normalizeSubscriptionFrequency('monthly'), 'weekly');
  assert.deepEqual(formatTopicLabels(['3d-rendering', 'typography'], 'zh'), ['3D 与渲染', '文字设计']);

  // Schedule due logic
  const monday = Date.parse('2026-12-21T01:00:00Z'); // Monday
  const tuesday = Date.parse('2026-12-22T01:00:00Z'); // Tuesday
  assert.equal(
    isSubscriberDueForDigest({ status: 'pending', frequency: 'daily', lastSentAt: null }, monday),
    false,
  );
  assert.equal(
    isSubscriberDueForDigest({ status: 'confirmed', frequency: 'daily', lastSentAt: null }, tuesday),
    true,
  );
  assert.equal(
    isSubscriberDueForDigest(
      { status: 'confirmed', frequency: 'daily', lastSentAt: new Date(tuesday - 10 * 3600 * 1000).toISOString() },
      tuesday,
    ),
    false,
  );
  assert.equal(
    isSubscriberDueForDigest(
      { status: 'confirmed', frequency: 'daily', lastSentAt: new Date(tuesday - 22 * 3600 * 1000).toISOString() },
      tuesday,
    ),
    true,
  );
  assert.equal(
    isSubscriberDueForDigest({ status: 'confirmed', frequency: 'weekly', lastSentAt: null }, monday),
    true,
  );
  assert.equal(
    isSubscriberDueForDigest({ status: 'confirmed', frequency: 'weekly', lastSentAt: null }, tuesday),
    false,
  );
  assert.equal(
    isSubscriberDueForDigest(
      { status: 'confirmed', frequency: 'weekly', lastSentAt: new Date(tuesday - 7 * 24 * 3600 * 1000).toISOString() },
      tuesday,
    ),
    true,
  );

  // Prompt selection & XSS-safe email rendering
  const catalog = {
    featured: [{ id: 'f-1', t: '精选', te: 'Featured', d: 'Prompt F1', m: 'nano-banana-3', c: 'photography' }],
    byCategory: {
      '3d-rendering': {
        count: 2,
        items: [
          { id: '3d-1', t: '<b>XSS</b> 3D', te: '3D One', d: '<script>alert(1)</script> Isometric studio', m: 'nano-banana-3', c: '3d-rendering' },
          { id: '3d-2', t: '3D 陶瓷', te: '3D Two', d: 'Clay render', m: 'nano-banana-3', c: '3d-rendering' },
        ],
      },
      'posters-layout': {
        count: 1,
        items: [
          { id: 'p-1', t: '瑞士海报', te: 'Swiss Poster', d: 'Grid typography', m: 'nano-banana-3', c: 'posters-layout' },
        ],
      },
    },
  };
  const picked = selectDigestPromptsForTopics(catalog, ['3d-rendering', 'posters-layout'], 3, 1);
  assert.equal(picked.length, 3);
  assert.ok(picked.some((p) => p.c === '3d-rendering'));
  assert.ok(picked.some((p) => p.c === 'posters-layout'));

  const email = buildDigestEmailContent({
    brandName: 'BananaGallery.art',
    siteUrl: 'https://bananagallery.art',
    lang: 'zh',
    frequency: 'daily',
    topics: ['3d-rendering', 'posters-layout'],
    prompts: picked,
    manageUrl: 'https://bananagallery.art/api/preferences?t=abc',
    unsubUrl: 'https://bananagallery.art/api/unsubscribe?t=def',
    dateLabel: '2026-12-16',
  });
  assert.ok(email.subject.includes('每日灵感'));
  assert.ok(!email.html.includes('<script>alert(1)</script>'));
  assert.ok(email.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(email.html.includes('/api/preferences?t=abc'));
});



