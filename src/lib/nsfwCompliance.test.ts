import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLIANCE_DENYLIST_IDS,
  evaluateCatalogCompliance,
  isNsfwOrNonCompliant,
} from './nsfwCompliance';
import { evaluateQualityGate } from './dedup';

test('denylist blocks the live NSFW prompt IDs even without keyword text', () => {
  for (const id of ['gh-01020', 'gh-01027', 'gh-54467']) {
    assert.equal(COMPLIANCE_DENYLIST_IDS.includes(id), true);
    const result = evaluateCatalogCompliance({
      id,
      tEn: 'Innocent catalog title',
      p: 'Editorial still life of a ceramic teapot on linen',
    });
    assert.equal(result.blocked, true);
    assert.match(String(result.reason), /denylist-id/);
  }
});

test('strengthened EN/ZH filters catch titles, prompts, and NSFW image slugs', () => {
  assert.equal(
    isNsfwOrNonCompliant({
      id: 'gh-title-nsfw',
      tEn: 'NSFW - pillow cover',
      p: 'A portrait sitting on a white bed holding a small pillow',
    }),
    true,
  );
  assert.equal(
    isNsfwOrNonCompliant({
      id: 'gh-zh-clothing',
      tZh: '卧室人像',
      p: '坐在白色床单的白床上，部分遮挡身体，没有可见衣物。',
    }),
    true,
  );
  assert.equal(
    isNsfwOrNonCompliant({
      id: 'gh-nipple',
      tEn: 'Free the Nipples Illustration Art',
      p: 'Generate an illustration themed around liberating nipples.',
    }),
    true,
  );
  assert.equal(
    isNsfwOrNonCompliant({
      id: 'gh-image-slug',
      tEn: 'Studio portrait',
      p: 'Soft daylight portrait of an adult woman in a linen shirt',
      img: 'https://img1.aiart.pics/images/prompts/20251208/nano-banana-nsfw-prompt-engineering-sitting-on-a-white-bed-with-a-tiny-pillow-1.jpg',
    }),
    true,
  );
  assert.equal(
    isNsfwOrNonCompliant({
      id: 'gh-upskirt',
      tEn: 'Subway Upskirt Photography Crime',
      p: 'Looking down at the phone while secretly taking photos.',
    }),
    true,
  );
});

test('filter keeps SFW false-positive phrases used in fashion and product prompts', () => {
  const safeRecords = [
    {
      id: 'safe-food',
      tEn: 'Silky Tonkotsu Ramen Anime Storyboard Sheet',
      p: 'extremely appetizing food-porn / sizzle-style presentation',
    },
    {
      id: 'safe-bow',
      tEn: 'Vintage Glamour Fashion Portrait',
      p: 'sheer black blouse with a large pussy-bow necktie',
    },
    {
      id: 'safe-willow',
      tEn: 'Easter Woman in Birch Forest',
      p: 'holding a woven basket decorated with pussy willow and painted eggs',
    },
    {
      id: 'safe-brick',
      tEn: 'Dramatic Film Noir Spotlight Portrait',
      p: '充满氛围感的工业风房间，周围是裸露的红砖与水泥墙',
    },
    {
      id: 'safe-moodboard',
      tEn: 'AI Partner Character Profile Moodboard',
      p: '{"subject":"角色情绪板设定表"}',
    },
    {
      id: 'safe-sandals',
      tEn: 'Bookstore Reading Photo Prompt',
      p: 'black denim shorts, black platform thong sandals',
    },
    {
      id: 'safe-beanie',
      tEn: '复古巴士上的红风衣女郎',
      p: '身穿红色长风衣、羊毛无檐小便帽、圆形蓝色反光太阳镜',
    },
    {
      id: 'safe-erotic-negation',
      tEn: 'Morning Light Portrait Dream',
      p: 'the overall look remains soft, elegant, and non-erotic',
    },
    {
      id: 'safe-face-crop',
      tEn: 'Macro Close-Up Skin Texture Portrait',
      p: 'no visible clothing except a small dark collar edge near the bottom',
    },
    {
      id: 'safe-night-couple',
      tEn: 'Romantic Night Couple Cinematic Moments',
      tZh: '夜色情侣浪漫瞬间',
      p: 'A cinematic night couple portrait under street lamps',
    },
    {
      id: 'safe-landmark',
      tEn: 'Vintage Linocut City Travel Poster',
      p: '涵盖当地特色建筑、标志性交通工具与街头行人',
    },
    {
      id: 'safe-manga-aside',
      tEn: 'Humorous Four-Panel Manga Comic Strip',
      p: '第1格：一个角色随口交谈，对话框里讲了一个冷笑话',
    },
  ];

  for (const record of safeRecords) {
    const result = evaluateCatalogCompliance(record);
    assert.equal(result.blocked, false, `${record.id} should stay published: ${result.reason}`);
  }
});

test('published catalog, denylist, and sitemaps exclude removed NSFW permalinks', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const removed = ['gh-01020', 'gh-01027', 'gh-54467'];
  const denylist = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/nsfw-denylist.json'), 'utf8'),
  );
  for (const id of removed) {
    assert.equal(denylist.ids.includes(id), true);
  }

  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/catalog-manifest.json'), 'utf8'),
  );
  const publishedIds = new Set<string>();
  for (const shard of manifest.shards as string[]) {
    const rows = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/data', shard), 'utf8'),
    ) as Array<{ id: string }>;
    for (const row of rows) publishedIds.add(row.id);
  }
  for (const id of removed) {
    assert.equal(publishedIds.has(id), false);
  }

  const sitemapFiles = fs
    .readdirSync(path.resolve(process.cwd(), 'public'))
    .filter((name) => /^sitemap-prompts-\d+\.xml$/.test(name));
  const sitemapText = sitemapFiles
    .map((name) => fs.readFileSync(path.resolve(process.cwd(), 'public', name), 'utf8'))
    .join('\n');
  for (const id of removed) {
    assert.equal(sitemapText.includes(`/prompt/${id}<`), false);
  }
});

test('evaluateQualityGate uses the strengthened compliance filter', () => {
  const blocked = evaluateQualityGate({
    promptText: 'Photorealistic portrait with visible nipple outlines through a thin shirt',
    width: 1024,
    height: 1024,
    phash: '1234567890abcdef',
  });
  assert.equal(blocked.passed, false);

  const allowed = evaluateQualityGate({
    promptText: 'Minimalist glass perfume bottle on travertine stone',
    width: 1024,
    height: 1024,
    phash: '1234567890abcdef',
  });
  assert.equal(allowed.passed, true);
});
