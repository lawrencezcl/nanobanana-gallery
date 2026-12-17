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
      titleZh: '27 大开源仓库直连采集',
      titleEn: '27 Open-Source Prompt Datasets',
      shortTitleZh: '开源采集',
      shortTitleEn: 'Open Harvest',
      summaryZh:
        '每 4 小时自动同步全球 27 个高星 Nano Banana 3、Nano Banana Pro 与多模态提示词开源库（含 GitHub 与 HuggingFace 数据集），保留原始作者署名、原图直链与出处 URL。',
      summaryEn:
        'Synced every 4 hours across 27 top-starred GitHub & HuggingFace Nano Banana 3, Pro, and visual prompt datasets with full author attribution and source URLs.',
      metrics: [
        { labelZh: '原始抓取样本', labelEn: 'Raw Candidates', value: '177,000+' },
        { labelZh: '直连开源仓库', labelEn: 'Open Datasets', value: '27' },
        { labelZh: '自动同步周期', labelEn: 'Sync Cadence', value: '4h' },
      ],
      highlightsZh: [
        '覆盖 BeatAPI、Goku-OpenLab、EvoLinkAI、RaphaelAI-OpenLab、ImgEdify、gpt-image2 等 27 大开源库',
        '兼容 Markdown 表格、JSON/JSONL 索引与结构化 Prompt-as-Code 模板',
      ],
      highlightsEn: [
        'Indexes BeatAPI, Goku-OpenLab, EvoLinkAI, RaphaelAI-OpenLab, ImgEdify, and gpt-image2 drops',
        'Parses Markdown galleries, JSON/JSONL catalogs, and structured Prompt-as-Code templates',
      ],
      repos: [
        'beatapi/nano-banana-3-production-prompts',
        'Goku-OpenLab/nano-banana-pro-prompts-datasets',
        'EvoLinkAI/Awesome-Nano-Banana-3-prompt-library',
        'RaphaelAI-OpenLab/awesome-nano-banana-3-prompts',
        'ImgEdify/awesome-nano-banana-pro-prompts',
        'gpt-image2/awesome-gptimage2-prompts',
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
        { labelZh: '已剔除重复项', labelEn: 'Duplicates Eliminated', value: '50,877' },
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
      titleZh: '61 分片全球边缘节点即时交付',
      titleEn: '61-Shard Global Edge Delivery',
      shortTitleZh: '边缘交付',
      shortTitleEn: 'Edge Delivery',
      summaryZh:
        '全量数据按紧凑 Schema 拆分为 71 个静态 JSON 分片与边缘 SEO 索引，部署至 Cloudflare 全球节点，首屏毫秒级呈现并支持按需全文检索。',
      summaryEn:
        'Packaged into 71 compact static JSON shards and an edge SEO lookup index on Cloudflare global nodes for instant first paint and on-demand full-catalog search.',
      metrics: [
        { labelZh: '线上实测库容', labelEn: 'Live Prompts', value: formattedTotal },
        { labelZh: '渐进加载分片', labelEn: 'JSON Shards', value: '71' },
        { labelZh: '搜索引擎收录', labelEn: 'SEO Permalinks', value: '70,200+' },
      ],
      highlightsZh: [
        '首屏仅加载核心精选分片（约 450 KB），检索与筛选时按需并发拉取全库 70,200+ 样本',
        '原生输出 JSON-LD、15 分片 Image Sitemap、RSS 与 llms.txt 语义索引',
      ],
      highlightsEn: [
        'Loads only the priority editorial shard (~450 KB) on first paint and streams the full 70K+ index on demand',
        'Serves dynamic JSON-LD, 15-shard Image Sitemaps, RSS feeds, and llms.txt for search & AI crawlers',
      ],
    },
  ];
}
