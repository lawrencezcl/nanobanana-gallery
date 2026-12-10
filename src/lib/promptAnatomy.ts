export type AnatomyKind =
  | 'subject'
  | 'scene'
  | 'style'
  | 'camera'
  | 'lighting'
  | 'typography'
  | 'other';

export interface AnatomySegment {
  text: string;
  kind: AnatomyKind;
}

const KEYWORD_RULES: { kind: AnatomyKind; patterns: RegExp[] }[] = [
  {
    kind: 'typography',
    patterns: [
      /\b(typography|font|lettering|calligraphy|serif|sans-serif|headline|poster text|reading|title|caption|logo|label|monogram)\b/i,
      /(字体|书法|文字|排版|标题|标语|文案|海报字|印刷体|衬线)/,
    ],
  },
  {
    kind: 'camera',
    patterns: [
      /\b(35mm|50mm|85mm|leica|kodak|portra|hasselblad|macro|wide[- ]angle|close[- ]up|shallow depth|bokeh|f\/\d|isometric|top[- ]down|bird'?s[- ]eye|orthographic|telephoto|film grain|aspect|8k|4k)\b/i,
      /(镜头|广角|特写|微距|景深|虚化|胶片|徕卡|等轴测|俯拍|仰拍|三视图|焦段|颗粒感)/,
    ],
  },
  {
    kind: 'lighting',
    patterns: [
      /\b(lighting|sunlight|golden hour|blue hour|rim light|volumetric|caustics|shadows?|flash|tungsten|glow|backlit|diffused|chiaroscuro|ambient|sunlit|neon|softbox|overcast)\b/i,
      /(光线|光照|逆光|侧光|柔光|黄金时刻|蓝调时刻|阴影|闪光灯|丁达尔|霓虹|光影|暖光|自然光|阳光)/,
    ],
  },
  {
    kind: 'style',
    patterns: [
      /\b(style|aesthetic|gouache|watercolor|oil painting|editorial|minimalist|brutalist|bauhaus|swiss|cyberpunk|ghibli|pixar|octane|unreal|risograph|ukiyo-e|flat illustration|vector|svg|photorealistic|cinematic|documentary|vintage|retro|90s|3d render|clay|pixel art|matte painting|monochrome)\b/i,
      /(风格|插画|水彩|水粉|赛博朋克|极简|粗野主义|包豪斯|皮克斯|渲染|矢量|扁平|胶片感|纪实|复古|国风|浮世绘|手办|盲盒|写实|电影感|油画|版画)/,
    ],
  },
  {
    kind: 'scene',
    patterns: [
      /\b(in a|at dusk|overlooking|alley|cafe|café|interior|street|studio|background|plinth|mountain|lake|orbiting|forest|room|city|tokyo|kyoto|desert|ocean|architecture|pavilion|conservatory|kitchen|gallery|desk|table|window|garden|rain)\b/i,
      /(场景|背景|街景|巷子|室内|咖啡馆|京都|东京|湖畔|山谷|太空|工作室|展厅|桌面|窗边|雨夜|街头|森林|厨房|架构|建筑)/,
    ],
  },
];

/**
 * Splits a prompt into clause segments and classifies each into subject / scene / style / camera / lighting / typography.
 */
export function parsePromptAnatomy(prompt: string): AnatomySegment[] {
  const rawClauses = prompt
    .split(/(?<=[,，;；。])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawClauses.length === 0) return [];

  return rawClauses.map((clause, index) => {
    for (const rule of KEYWORD_RULES) {
      if (rule.patterns.some((p) => p.test(clause))) {
        return { text: clause, kind: rule.kind };
      }
    }
    // First uncategorized clause is typically the core subject
    if (index === 0) {
      return { text: clause, kind: 'subject' };
    }
    return { text: clause, kind: 'other' };
  });
}

/**
 * Summarizes which structural dimensions are present in a prompt.
 */
export function summarizeAnatomy(segments: AnatomySegment[]): Record<AnatomyKind, number> {
  const counts: Record<AnatomyKind, number> = {
    subject: 0,
    scene: 0,
    style: 0,
    camera: 0,
    lighting: 0,
    typography: 0,
    other: 0,
  };
  for (const seg of segments) {
    counts[seg.kind] += 1;
  }
  return counts;
}

export interface AnatomyShare {
  kind: AnatomyKind;
  count: number;
  percent: number;
}

const ORDERED_KINDS: AnatomyKind[] = [
  'subject',
  'scene',
  'style',
  'camera',
  'lighting',
  'typography',
  'other',
];

/**
 * Computes proportional composition shares (summing to 100%) across active prompt anatomy dimensions.
 */
export function computeAnatomyComposition(segments: AnatomySegment[]): AnatomyShare[] {
  if (segments.length === 0) return [];
  const counts = summarizeAnatomy(segments);
  const total = segments.length;
  const active = ORDERED_KINDS.filter((kind) => counts[kind] > 0).map((kind) => ({
    kind,
    count: counts[kind],
    percent: Math.round((counts[kind] / total) * 100),
  }));

  const sum = active.reduce((acc, item) => acc + item.percent, 0);
  if (active.length > 0 && sum !== 100) {
    active[0] = { ...active[0], percent: Math.max(1, active[0].percent + (100 - sum)) };
  }
  return active;
}

