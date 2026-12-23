import type { Language } from '../types/case';

export const TRANSLATIONS: Record<
  Language,
  {
    nav: {
      explore: string;
      videos: string;
      pavilion: string;
      categories: string;
      admin: string;
      about: string;
      langToggle: string;
    };
    hero: {
      kicker: string;
      title: string;
      subtitle: string;
      searchPlaceholder: string;
      searchButton: string;
      statsCases: string;
      statsCoverage: string;
      statsCadence: string;
      statsModels: string;
    };
    filters: {
      allCategories: string;
      model: string;
      aspect: string;
      resolution: string;
      sortLatest: string;
      sortPopular: string;
      sortRandom: string;
      shuffle: string;
      reset: string;
      showingPrefix: string;
      showingSuffix: string;
      moreFilters: string;
      hideFilters: string;
    };
    card: {
      copyPrompt: string;
      copied: string;
      svgLayered: string;
      viewDetail: string;
      loadMore: string;
      emptyTitle: string;
      emptyDesc: string;
      emptyReset: string;
    };
    detail: {
      close: string;
      copyPrompt: string;
      copied: string;
      promptLabel: string;
      anatomyToggle: string;
      anatomyLegend: Record<string, string>;
      specsTitle: string;
      model: string;
      resolution: string;
      aspect: string;
      quality: string;
      phash: string;
      views: string;
      copies: string;
      sourceTitle: string;
      openSource: string;
      c2paTitle: string;
      c2paVerified: string;
      c2paPending: string;
      c2paDesc: string;
      similarTitle: string;
      variantNote: string;
    };
    categoriesPage: {
      title: string;
      subtitle: string;
      backAll: string;
      popularTags: string;
      casesCount: string;
      expectedShare: string;
    };
    admin: {
      title: string;
      subtitle: string;
      runSyncNow: string;
      syncing: string;
      syncResultPrefix: string;
      kpiPublished: string;
      kpiPending: string;
      kpiCoverage: string;
      kpiSuccess: string;
      kpiDedup: string;
      syncRunsTitle: string;
      syncRunsDesc: string;
      colRunId: string;
      colTrigger: string;
      colSources: string;
      colNewVar: string;
      colDupFilt: string;
      colRate: string;
      queueTitle: string;
      queueDesc: string;
      queueEmpty: string;
      approve: string;
      reject: string;
      changeCategory: string;
      balanceTitle: string;
      balanceDesc: string;
      overweightAlert: string;
      batchTitle: string;
      batchDesc: string;
      batchTagPlaceholder: string;
      batchApply: string;
      batchResult: string;
    };
    about: {
      title: string;
      subtitle: string;
      archTitle: string;
      complianceTitle: string;
      disclaimerBody: string;
      c2paBody: string;
      takedownTitle: string;
      takedownDesc: string;
      fieldCaseId: string;
      fieldName: string;
      fieldEmail: string;
      fieldUrl: string;
      fieldReason: string;
      submitTakedown: string;
      takedownSuccess: string;
      takedownError: string;
      recentTickets: string;
    };
    footer: {
      disclaimer: string;
      rights: string;
    };
  }
> = {
  zh: {
    nav: {
      explore: '探索灵感',
      videos: '视频画廊',
      pavilion: '3D 展馆',
      categories: '分类目录',
      admin: '管理后台',
      about: '关于与合规',
      langToggle: 'EN',
    },
    hero: {
      kicker: 'Nano Banana 3 · Pro · 2.1 文生图提示词灵感库',
      title: '发现可复用的 Nano Banana 图文提示词案例',
      subtitle: '聚合 GitHub 开源仓库、提示词库站与社区精选，每 4 小时自动去重分类更新，支持中英文检索与一键复制。',
      searchPlaceholder: '搜索提示词、风格或主题，例如「猫咖啡」「产品海报」「Bauhaus」...',
      searchButton: '搜索',
      statsCases: '冷启动目标库容',
      statsCoverage: '提示词覆盖率',
      statsCadence: '增量采集节奏',
      statsModels: '覆盖模型代际',
    },
    filters: {
      allCategories: '全部分类',
      model: '模型版本',
      aspect: '画面比例',
      resolution: '分辨率',
      sortLatest: '最新收录',
      sortPopular: '热度排行',
      sortRandom: '随机灵感',
      shuffle: '换一批',
      reset: '重置筛选',
      showingPrefix: '当前展示',
      showingSuffix: '个已发布案例',
      moreFilters: '高级筛选',
      hideFilters: '收起筛选',
    },
    card: {
      copyPrompt: '复制提示词',
      copied: '已复制',
      svgLayered: 'NB3 拆图层 SVG',
      viewDetail: '查看详情',
      loadMore: '加载更多案例',
      emptyTitle: '没有找到匹配的案例',
      emptyDesc: '尝试放宽模型、分辨率筛选条件，或使用更简短的中英文关键词重新检索。',
      emptyReset: '清空全部筛选条件',
    },
    detail: {
      close: '关闭详情',
      copyPrompt: '一键复制提示词',
      copied: '提示词已复制到剪贴板',
      promptLabel: '原始提示词 Prompt',
      anatomyToggle: '提示词结构解析',
      anatomyLegend: {
        subject: '主体 Subject',
        scene: '场景 Scene',
        style: '风格 Style',
        camera: '镜头 Camera',
        lighting: '光照 Lighting',
        typography: '文字 Typography',
        other: '补充修饰',
      },
      specsTitle: '图像与入库参数',
      model: '模型版本',
      resolution: '分辨率',
      aspect: '比例',
      quality: '提示词质量分',
      phash: '感知哈希 pHash',
      views: '浏览量',
      copies: '复制次数',
      sourceTitle: '来源与溯源',
      openSource: '查看原始出处',
      c2paTitle: 'C2PA / SynthID 内容凭证',
      c2paVerified: '含原生 C2PA 内容凭证',
      c2paPending: '已标注 AI 生成来源',
      c2paDesc: '本案例为 AI 生成艺术作品，仅供提示词学习与视觉参考。',
      similarTitle: '相似案例推荐',
      variantNote: '视觉变体，源自案例',
    },
    categoriesPage: {
      title: '12 大类视觉分类目录',
      subtitle: '基于 Gemini 自动分类与比例平衡阈值维护，单类超过 40% 自动降权采集。',
      backAll: '返回全部分类',
      popularTags: '该类热门风格标签',
      casesCount: '个案例',
      expectedShare: '预期占比',
    },
    admin: {
      title: '采集与审核管理后台',
      subtitle: '监控每 4 小时 GitHub Actions 增量采集任务、处理待审核队列并维护 12 大类占比平衡。',
      runSyncNow: '执行增量采集',
      syncing: '正在运行去重与质量闸门...',
      syncResultPrefix: '本轮采集完成：',
      kpiPublished: '线上已发布案例',
      kpiPending: '待审核队列',
      kpiCoverage: '提示词覆盖率',
      kpiSuccess: '平均采集成功率',
      kpiDedup: '双层去重拦截率',
      syncRunsTitle: '每 4 小时采集流水线记录',
      syncRunsDesc: '覆盖提示词库站（65%）、社媒通道（25%）与 GitHub 开源仓库（10%）。',
      colRunId: '任务批次',
      colTrigger: '触发方式',
      colSources: '信源明细',
      colNewVar: '新增 / 变体',
      colDupFilt: '去重 / 过滤',
      colRate: '成功率',
      queueTitle: '待审核案例队列',
      queueDesc: '所有新采集案例经 NSFW 筛查与去重后进入 pending 队列，确认后即时上架。',
      queueEmpty: '当前审核队列已清空，所有合规案例均已发布。',
      approve: '审核通过并上架',
      reject: '驳回归档',
      changeCategory: '调整分类',
      balanceTitle: '12 大类库容分布监控',
      balanceDesc: '对比实际发布占比与设计预期，单类超过 40% 将触发采集降权告警。',
      overweightAlert: '超 40% 降权告警',
      batchTitle: '按标签批量修正分类',
      batchDesc: '输入风格标签（如 swiss-grid、cat-cafe、svg-layered），将匹配案例统一迁入目标分类。',
      batchTagPlaceholder: '输入风格标签，例如 svg-layered',
      batchApply: '批量迁移分类',
      batchResult: '已更新匹配案例数量：',
    },
    about: {
      title: '关于 NanoBanana Gallery 与版权合规',
      subtitle: '透明的自动化采集架构、C2PA 内容凭证标注与 24 小时版权下架通道。',
      archTitle: '五层全自动采集与展示架构',
      complianceTitle: '内容安全与版权声明',
      disclaimerBody: '本站所展示图像与提示词均来自公开开源仓库、提示词社区及创作者公开分享，属于 AI 生成艺术，仅供提示词工程学习与创意参考。每条案例均完整保留原始出处链接与作者署名。',
      c2paBody: 'Nano Banana 3 原生输出 C2PA 内容凭证与 SynthID 数字水印。我们在详情页明确标识内容凭证状态，推动负责任的生成式影像使用规范。',
      takedownTitle: '版权与下架申请通道（24h 响应）',
      takedownDesc: '如您是某条案例的原作者并希望撤回展示或修改署名，请提交下方表单，我们将在 24 小时内处理下线。',
      fieldCaseId: '案例编号（可选，如 nb-2026-001）',
      fieldName: '联系人 / 作者署名',
      fieldEmail: '联系邮箱',
      fieldUrl: '原始作品链接',
      fieldReason: '下架或署名修正说明',
      submitTakedown: '提交下架申请',
      takedownSuccess: '已收到您的下架工单，系统已记录并将在 24 小时内处理完毕。',
      takedownError: '请完整填写联系邮箱、原始链接与说明内容。',
      recentTickets: '最近提交的合规工单',
    },
    footer: {
      disclaimer: 'AI 生成艺术灵感库，仅供学习与提示词研究参考 · 每条案例均保留原始出处',
      rights: 'NanoBanana Gallery · 开源采集流水线驱动',
    },
  },
  en: {
    nav: {
      explore: 'Explore',
      videos: 'Videos',
      pavilion: '3D Pavilion',
      categories: 'Categories',
      admin: 'Admin',
      about: 'About',
      langToggle: '中文',
    },
    hero: {
      kicker: 'Nano Banana 3 · Pro · 2.1 Prompt & Visual Archive',
      title: 'Discover Reusable Nano Banana Image Prompts',
      subtitle: 'Curated from open-source GitHub repos, prompt directories, and creator feeds. Deduplicated and categorized every 4 hours with instant prompt copy.',
      searchPlaceholder: 'Search prompts, styles, or subjects (e.g. "cat cafe", "perfume", "Bauhaus")...',
      searchButton: 'Search',
      statsCases: 'Cold-Start Target',
      statsCoverage: 'Prompt Coverage',
      statsCadence: 'Sync Cadence',
      statsModels: 'Model Coverage',
    },
    filters: {
      allCategories: 'All Categories',
      model: 'Model',
      aspect: 'Aspect Ratio',
      resolution: 'Resolution',
      sortLatest: 'Latest',
      sortPopular: 'Popular',
      sortRandom: 'Random',
      shuffle: 'Shuffle',
      reset: 'Reset Filters',
      showingPrefix: 'Showing',
      showingSuffix: 'published cases',
      moreFilters: 'Filters',
      hideFilters: 'Hide Filters',
    },
    card: {
      copyPrompt: 'Copy Prompt',
      copied: 'Copied',
      svgLayered: 'NB3 Layered SVG',
      viewDetail: 'Inspect',
      loadMore: 'Load More Cases',
      emptyTitle: 'No matching cases found',
      emptyDesc: 'Try clearing model or resolution filters, or search with broader keywords.',
      emptyReset: 'Reset All Filters',
    },
    detail: {
      close: 'Close',
      copyPrompt: 'Copy Full Prompt',
      copied: 'Prompt copied to clipboard',
      promptLabel: 'Original Prompt',
      anatomyToggle: 'Prompt Anatomy',
      anatomyLegend: {
        subject: 'Subject',
        scene: 'Scene',
        style: 'Style',
        camera: 'Camera',
        lighting: 'Lighting',
        typography: 'Typography',
        other: 'Detail',
      },
      specsTitle: 'Technical Metadata',
      model: 'Model',
      resolution: 'Resolution',
      aspect: 'Aspect Ratio',
      quality: 'Prompt Quality',
      phash: 'Perceptual Hash',
      views: 'Views',
      copies: 'Copies',
      sourceTitle: 'Source Attribution',
      openSource: 'Open Original Source',
      c2paTitle: 'C2PA / SynthID Provenance',
      c2paVerified: 'Native C2PA Credentials Present',
      c2paPending: 'Labeled AI-Generated Content',
      c2paDesc: 'AI-generated visual art curated strictly for prompt engineering study and reference.',
      similarTitle: 'Similar Cases',
      variantNote: 'Visual variant of',
    },
    categoriesPage: {
      title: '12 Visual Categories',
      subtitle: 'Maintained via automated Gemini classification and dynamic throttling whenever any single category exceeds 40%.',
      backAll: 'All Categories',
      popularTags: 'Popular Style Tags',
      casesCount: 'cases',
      expectedShare: 'Target Share',
    },
    admin: {
      title: 'Collection & Moderation Console',
      subtitle: 'Monitor 4-hour GitHub Actions incremental sync runs, review pending cases, and balance the 12-category taxonomy.',
      runSyncNow: 'Run Incremental Sync',
      syncing: 'Running dedup & quality gate...',
      syncResultPrefix: 'Sync completed:',
      kpiPublished: 'Published Cases',
      kpiPending: 'Pending Review',
      kpiCoverage: 'Prompt Coverage',
      kpiSuccess: 'Avg Sync Success',
      kpiDedup: 'Dedup Catch Rate',
      syncRunsTitle: '4-Hour Sync Pipeline Runs',
      syncRunsDesc: 'Blended intake across prompt directories (65%), social channels (25%), and GitHub repos (10%).',
      colRunId: 'Run ID',
      colTrigger: 'Trigger',
      colSources: 'Source Breakdown',
      colNewVar: 'New / Variant',
      colDupFilt: 'Dup / Filtered',
      colRate: 'Success',
      queueTitle: 'Pending Moderation Queue',
      queueDesc: 'Newly ingested cases pass pHash/SimHash dedup and NSFW screening before entering pending review.',
      queueEmpty: 'Review queue is clear. All compliant cases are live.',
      approve: 'Approve & Publish',
      reject: 'Archive',
      changeCategory: 'Category',
      balanceTitle: '12-Category Balance Monitor',
      balanceDesc: 'Tracks live published share against target distribution; categories over 40% trigger throttle alerts.',
      overweightAlert: '> 40% Throttle Alert',
      batchTitle: 'Batch Re-Categorize by Tag',
      batchDesc: 'Enter a style tag (e.g. swiss-grid, cat-cafe, svg-layered) to move all matching cases to a target category.',
      batchTagPlaceholder: 'Enter style tag, e.g. svg-layered',
      batchApply: 'Apply Batch Move',
      batchResult: 'Updated matching cases:',
    },
    about: {
      title: 'About NanoBanana Gallery & Compliance',
      subtitle: 'Transparent five-layer automated collection architecture, C2PA provenance, and 24-hour takedown SLA.',
      archTitle: 'Five-Layer Automated Pipeline',
      complianceTitle: 'Content Safety & Attribution Policy',
      disclaimerBody: 'All showcased visuals and prompts are collected from public open-source repositories, prompt directories, and public creator posts. Content is AI-generated art provided strictly for study and reference, with full author and source attribution.',
      c2paBody: 'Nano Banana 3 embeds native C2PA Content Credentials and SynthID provenance. We surface credential status directly in every case detail sheet.',
      takedownTitle: 'Copyright & Takedown Channel (24h SLA)',
      takedownDesc: 'If you are the original creator of an indexed case and wish to remove it or update attribution, submit a request below for resolution within 24 hours.',
      fieldCaseId: 'Case ID (optional, e.g. nb-2026-001)',
      fieldName: 'Your Name / Creator Handle',
      fieldEmail: 'Contact Email',
      fieldUrl: 'Original Source URL',
      fieldReason: 'Reason for Removal or Attribution Update',
      submitTakedown: 'Submit Takedown Request',
      takedownSuccess: 'Takedown ticket received. Our team will process your request within 24 hours.',
      takedownError: 'Please provide a valid email, source URL, and reason.',
      recentTickets: 'Submitted Compliance Tickets',
    },
    footer: {
      disclaimer: 'AI-generated visual prompt archive for study & creative reference · Source attributed on every case',
      rights: 'NanoBanana Gallery · Automated 4h Sync Pipeline',
    },
  },
};
