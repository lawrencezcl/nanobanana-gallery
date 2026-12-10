export type PipelineStageId = 'harvest' | 'dedup' | 'curate' | 'deliver';

export interface PipelineStageMetric {
  labelZh: string;
  labelEn: string;
  value: string;
}

export interface PipelineStageSpec {
  id: PipelineStageId;
  step: string;
  titleZh: string;
  titleEn: string;
  shortTitleZh: string;
  shortTitleEn: string;
  summaryZh: string;
  summaryEn: string;
  metrics: PipelineStageMetric[];
  highlightsZh: string[];
  highlightsEn: string[];
  repos?: string[];
}

export function buildProvenancePipelineStages(
  totalPublished: number,
  nb3Count: number,
): PipelineStageSpec[] {
  const formattedTotal = totalPublished.toLocaleString();
  const formattedNb3 = nb3Count.toLocaleString();

  return [
    {
      id: 'harvest',
      step: '01',
      titleZh: '15 大开源仓库直连采集',
      titleEn: '15 Open-Source GitHub Datasets',
      shortTitleZh: '开源采集',
      shortTitleEn: 'GitHub Harvest',
      summaryZh:
        '每 4 小时自动同步全球 15 个高星 Nano Banana 3、Nano Banana Pro 与多模态提示词开源库，保留原始作者署名、原图直链与出处 URL。',
      summaryEn:
        'Synced every 4 hours across 15 top-starred open-source Nano Banana 3, Pro, and visual prompt repositories with full author attribution and source URLs.',
      metrics: [
        { labelZh: '原始抓取样本', labelEn: 'Raw Candidates', value: '60,563' },
        { labelZh: '直连开源仓库', labelEn: 'GitHub Repos', value: '15' },
        { labelZh: '自动同步周期', labelEn: 'Sync Cadence', value: '4h' },
      ],
      highlightsZh: [
        '覆盖 EvoLinkAI、RaphaelAI-OpenLab、xianyu110、ailingqu 等首发 NB3 仓库',
        '兼容 Markdown 表格、JSON 索引与结构化 Prompt-as-Code 模板',
      ],
      highlightsEn: [
        'Indexes EvoLinkAI, RaphaelAI-OpenLab, xianyu110, and ailingqu NB3 drops',
        'Parses Markdown galleries, JSON catalogs, and structured Prompt-as-Code templates',
      ],
      repos: [
        'EvoLinkAI/Awesome-Nano-Banana-3-prompt-library',
        'RaphaelAI-OpenLab/awesome-nano-banana-3-prompts',
        'YouMind-OpenLab/gpt-image-2-prompts-search',
        'YouMind-OpenLab/nano-banana-pro',
        'jqy-yo/awesome-gpt-image-2-prompts',
        'yukkcat/image-prompts',
      ],
    },
    {
      id: 'dedup',
      step: '02',
      titleZh: '双层指纹去重与质量门禁',
      titleEn: 'Dual-Layer Dedup & Quality Gate',
      shortTitleZh: '双层去重',
      shortTitleEn: 'Dual Dedup',
      summaryZh:
        '对每条候选作品执行 64-bit 视觉感知哈希（pHash）与文本 SimHash 双层指纹校验，拦截重复转载、低清缩略图与无效占位提示词。',
      summaryEn:
        'Every candidate passes 64-bit perceptual hashing (pHash) and prompt SimHash verification to eliminate reposts, low-res thumbnails, and stub prompts.',
      metrics: [
        { labelZh: '已剔除重复项', labelEn: 'Duplicates Eliminated', value: '25,339' },
        { labelZh: 'pHash 汉明阈值', labelEn: 'pHash Threshold', value: '≤ 6 bit' },
        { labelZh: '最低清晰度门禁', labelEn: 'Resolution Floor', value: '≥ 768px' },
      ],
      highlightsZh: [
        '视觉高度相似但提示词不同时自动归并标记为 Variant 变体',
        '过滤测试截图、空白占位与断链外部资源，保障全库可渲染',
      ],
      highlightsEn: [
        'Visually matching works with unique prompts are grouped cleanly as Variants',
        'Filters stub prompts, broken external URLs, and sub-768px thumbnails',
      ],
    },
    {
      id: 'curate',
      step: '03',
      titleZh: '双语安全过滤与 12 类均衡标引',
      titleEn: 'Bilingual SFW & 12-Category Taxonomy',
      shortTitleZh: '分类合规',
      shortTitleEn: 'SFW & Taxonomy',
      summaryZh:
        '结合中英文安全词库审查与 12 大创作分类自动标引，将单一分类占比控制在健康上限内，并保留 C2PA / SynthID 内容凭证状态。',
      summaryEn:
        'Applies bilingual SFW screening and balanced 12-category visual taxonomy classification while preserving C2PA / SynthID content provenance flags.',
      metrics: [
        { labelZh: '创作专题分类', labelEn: 'Curated Categories', value: '12' },
        { labelZh: 'NB3 实测样本', labelEn: 'NB3 Verified', value: `${formattedNb3}+` },
        { labelZh: '安全与凭证合规', labelEn: 'Provenance Gate', value: 'C2PA / SFW' },
      ],
      highlightsZh: [
        '自动解析主体、场景、风格、镜头、光影与文字排版 6 大 Prompt 维度',
        '提供 24 小时创作者署名更正与版权下架响应通道',
      ],
      highlightsEn: [
        'Automatically dissects Subject, Scene, Style, Camera, Lighting, and Typography tokens',
        'Includes a 24-hour creator attribution & copyright takedown workflow',
      ],
    },
    {
      id: 'deliver',
      step: '04',
      titleZh: '36 分片全球边缘节点即时交付',
      titleEn: '36-Shard Global Edge Delivery',
      shortTitleZh: '边缘交付',
      shortTitleEn: 'Edge Delivery',
      summaryZh:
        '全量数据按紧凑 Schema 拆分为 36 个静态 JSON 分片与边缘 SEO 索引，部署至 Cloudflare 全球节点，首屏毫秒级呈现并支持即时全文检索。',
      summaryEn:
        'Packaged into 36 compact static JSON shards and an edge SEO lookup index on Cloudflare global nodes for instant first paint and zero-latency search.',
      metrics: [
        { labelZh: '线上实测库容', labelEn: 'Live Prompts', value: formattedTotal },
        { labelZh: '渐进加载分片', labelEn: 'JSON Shards', value: '36' },
        { labelZh: '搜索引擎收录', labelEn: 'SEO Permalinks', value: '2,000+' },
      ],
      highlightsZh: [
        '首屏优先加载核心精选分片，后台静默预热全库支持 35,000+ 实时检索',
        '原生输出 JSON-LD、Image Sitemap、RSS 与 llms.txt 语义索引',
      ],
      highlightsEn: [
        'Loads priority editorial shards immediately while streaming the full 35K+ index in background',
        'Serves dynamic JSON-LD, Image Sitemaps, RSS feeds, and llms.txt for search & AI crawlers',
      ],
    },
  ];
}
