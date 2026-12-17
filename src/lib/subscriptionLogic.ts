export type DigestFrequency = 'daily' | 'weekly';

export interface SubscriptionTopicMeta {
  slug: string;
  nameZh: string;
  nameEn: string;
}

export const SUBSCRIPTION_TOPICS: SubscriptionTopicMeta[] = [
  { slug: 'all', nameZh: '全站精选', nameEn: 'All Curated' },
  { slug: 'portraits-selfies', nameZh: '人像与自拍', nameEn: 'Portraits & Selfies' },
  { slug: 'product-ecommerce', nameZh: '产品与电商', nameEn: 'Product & E-Commerce' },
  { slug: 'posters-layout', nameZh: '海报与版式', nameEn: 'Posters & Layout' },
  { slug: 'illustration-art', nameZh: '插画与艺术', nameEn: 'Illustration & Art' },
  { slug: 'photography', nameZh: '摄影风格', nameEn: 'Photography' },
  { slug: 'characters-ip', nameZh: '角色与 IP', nameEn: 'Characters & IP' },
  { slug: '3d-rendering', nameZh: '3D 与渲染', nameEn: '3D & Rendering' },
  { slug: 'typography', nameZh: '文字设计', nameEn: 'Typography Design' },
  { slug: 'stickers-assets', nameZh: '贴纸与素材', nameEn: 'Stickers & Assets' },
  { slug: 'scenes-environments', nameZh: '场景与环境', nameEn: 'Scenes & Environments' },
  { slug: 'memes-fun', nameZh: '梗图与趣味', nameEn: 'Memes & Fun' },
  { slug: 'scifi-fantasy', nameZh: '科幻与奇幻', nameEn: 'Sci-Fi & Fantasy' },
];

export const VALID_TOPIC_SLUGS = new Set(SUBSCRIPTION_TOPICS.map((t) => t.slug));

export function normalizeSubscriptionTopics(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['all'];
  const cleaned = Array.from(
    new Set(
      raw
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().toLowerCase())
        .filter((slug) => VALID_TOPIC_SLUGS.has(slug)),
    ),
  );
  if (cleaned.length === 0 || cleaned.includes('all')) return ['all'];
  return cleaned.slice(0, 12);
}

export function normalizeSubscriptionFrequency(raw: unknown): DigestFrequency {
  return raw === 'daily' ? 'daily' : 'weekly';
}

export function formatTopicLabels(topics: string[], lang: 'zh' | 'en'): string[] {
  const normalized = normalizeSubscriptionTopics(topics);
  const bySlug = new Map(SUBSCRIPTION_TOPICS.map((t) => [t.slug, t]));
  return normalized.map((slug) => {
    const meta = bySlug.get(slug);
    if (!meta) return slug;
    return lang === 'zh' ? meta.nameZh : meta.nameEn;
  });
}

export interface DigestPromptItem {
  id: string;
  t: string;
  te: string;
  d: string;
  m: string;
  c: string;
}

export interface DigestCatalogIndex {
  totalCatalogCount?: number;
  featured?: DigestPromptItem[];
  byCategory?: Record<string, { count: number; items: DigestPromptItem[] }>;
}

/**
 * Determines whether a confirmed subscriber is eligible to receive a digest at `nowMs`.
 * - Daily subscribers: eligible if never sent, or >= 20 hours since last digest.
 * - Weekly subscribers: eligible if never sent and today is Monday (UTC) OR >= 6.5 days since last digest (or forceWeekly=true).
 */
export function isSubscriberDueForDigest(
  params: {
    status: string;
    frequency: DigestFrequency;
    lastSentAt: string | null | undefined;
  },
  nowMs: number,
  options?: { forceCadence?: DigestFrequency | 'all' },
): boolean {
  if (params.status !== 'confirmed') return false;
  const freq = normalizeSubscriptionFrequency(params.frequency);
  if (options?.forceCadence && options.forceCadence !== 'all' && options.forceCadence !== freq) {
    return false;
  }

  const lastMs = params.lastSentAt ? Date.parse(params.lastSentAt) : Number.NaN;
  const hourMs = 3600 * 1000;

  if (freq === 'daily') {
    if (!Number.isFinite(lastMs)) return true;
    return nowMs - lastMs >= 20 * hourMs;
  }

  // Weekly cadence
  const utcDay = new Date(nowMs).getUTCDay(); // 1 = Monday
  if (!Number.isFinite(lastMs)) {
    return options?.forceCadence === 'weekly' || utcDay === 1;
  }
  return nowMs - lastMs >= 6.5 * 24 * hourMs;
}

/**
 * Picks diverse curated prompts matching the subscriber's chosen topics, rotating deterministically
 * by `rotationSeed` (e.g., day-of-year or ISO week number) so consecutive digests stay fresh.
 */
export function selectDigestPromptsForTopics(
  catalog: DigestCatalogIndex | null | undefined,
  topics: string[],
  count = 6,
  rotationSeed = 0,
): DigestPromptItem[] {
  if (!catalog) return [];
  const normalized = normalizeSubscriptionTopics(topics);
  const pools: DigestPromptItem[][] = [];

  if (normalized.includes('all')) {
    if (Array.isArray(catalog.featured) && catalog.featured.length > 0) {
      pools.push(catalog.featured);
    }
    if (catalog.byCategory) {
      for (const bucket of Object.values(catalog.byCategory)) {
        if (Array.isArray(bucket?.items) && bucket.items.length > 0) {
          pools.push(bucket.items);
        }
      }
    }
  } else if (catalog.byCategory) {
    for (const slug of normalized) {
      const bucket = catalog.byCategory[slug];
      if (Array.isArray(bucket?.items) && bucket.items.length > 0) {
        pools.push(bucket.items);
      }
    }
  }

  if (pools.length === 0 && Array.isArray(catalog.featured)) {
    pools.push(catalog.featured);
  }
  if (pools.length === 0) return [];

  const picked: DigestPromptItem[] = [];
  const seen = new Set<string>();
  const safeSeed = Math.abs(Math.floor(rotationSeed));

  let pass = 0;
  while (picked.length < count && pass < 25) {
    let added = false;
    for (let pIdx = 0; pIdx < pools.length && picked.length < count; pIdx++) {
      const pool = pools[(pIdx + safeSeed) % pools.length];
      if (!pool || pool.length === 0) continue;
      const itemIdx = (pass + safeSeed * 2) % pool.length;
      const item = pool[itemIdx];
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        picked.push(item);
        added = true;
      }
    }
    if (!added) break;
    pass += 1;
  }

  return picked;
}

export function escapeEmailHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildDigestEmailContent(params: {
  brandName: string;
  siteUrl: string;
  lang: 'zh' | 'en';
  frequency: DigestFrequency;
  topics: string[];
  prompts: DigestPromptItem[];
  manageUrl: string;
  unsubUrl: string;
  dateLabel?: string;
}): { subject: string; html: string; text: string } {
  const isZh = params.lang === 'zh';
  const topicLabels = formatTopicLabels(params.topics, params.lang);
  const topicSummary = topicLabels.slice(0, 3).join(' · ') + (topicLabels.length > 3 ? '…' : '');
  const freqLabel = isZh
    ? params.frequency === 'daily'
      ? '每日灵感'
      : '每周精选'
    : params.frequency === 'daily'
      ? 'Daily Inspiration'
      : 'Weekly Digest';

  const dateTag = params.dateLabel || new Date().toISOString().slice(0, 10);
  const subject = isZh
    ? `[${params.brandName} ${freqLabel}] ${topicSummary} · ${params.prompts.length} 条专业 Nano Banana 3 提示词 (${dateTag})`
    : `[${params.brandName} ${freqLabel}] ${topicSummary} — ${params.prompts.length} Pro Nano Banana 3 Prompts (${dateTag})`;

  const safeOrigin = params.siteUrl.replace(/\/+$/, '');
  const cardsHtml = params.prompts
    .map((item, idx) => {
      const title = isZh ? item.t || item.te : item.te || item.t;
      const promptUrl = `${safeOrigin}/prompt/${encodeURIComponent(item.id)}`;
      const catMeta = SUBSCRIPTION_TOPICS.find((t) => t.slug === item.c);
      const catLabel = catMeta ? (isZh ? catMeta.nameZh : catMeta.nameEn) : item.c;
      return `
      <tr>
        <td style="padding:0 0 14px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
            <tr>
              <td style="padding:16px 18px;">
                <div style="font-size:11px;font-weight:600;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">
                  #${idx + 1} &middot; ${escapeEmailHtml(catLabel)} &middot; ${escapeEmailHtml(item.m || 'nano-banana-3')}
                </div>
                <div style="font-size:16px;font-weight:700;color:#18181b;margin-bottom:8px;line-height:1.35;">
                  <a href="${escapeEmailHtml(promptUrl)}" style="color:#18181b;text-decoration:none;">${escapeEmailHtml(title)}</a>
                </div>
                <div style="font-size:13px;color:#3f3f46;line-height:1.6;background:#f4f4f5;padding:10px 12px;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-bottom:12px;">
                  ${escapeEmailHtml(item.d)}
                </div>
                <a href="${escapeEmailHtml(promptUrl)}" style="display:inline-block;padding:8px 14px;background:#F5C400;color:#18181b;font-size:12px;font-weight:700;text-decoration:none;border-radius:8px;">
                  ${isZh ? '查看原图并一键复制 Prompt →' : 'View Artwork & Copy Prompt →'}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="${isZh ? 'zh-CN' : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf9f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf9f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
          <tr>
            <td style="padding:18px 20px;background:#18181b;border-radius:14px 14px 0 0;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;color:#F5C400;letter-spacing:0.06em;text-transform:uppercase;">
                ${escapeEmailHtml(params.brandName)} &middot; ${escapeEmailHtml(freqLabel)}
              </div>
              <h1 style="margin:6px 0 4px 0;font-size:20px;line-height:1.3;color:#ffffff;">
                ${isZh ? '为您精选的专业提示词灵感' : 'Curated Professional Prompt Inspiration'}
              </h1>
              <div style="font-size:12px;color:#d4d4d8;">
                ${isZh ? '订阅主题：' : 'Topics: '}${escapeEmailHtml(topicLabels.join(' / '))} &middot; ${escapeEmailHtml(dateTag)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 0 8px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${cardsHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 20px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;font-size:12px;color:#71717a;line-height:1.6;">
              <div>
                ${isZh ? '想调整关注的主题或切换「每日 / 每周」推送频率？' : 'Want to update your topics or switch between Daily / Weekly?'}
                <a href="${escapeEmailHtml(params.manageUrl)}" style="color:#18181b;font-weight:600;text-decoration:underline;">
                  ${isZh ? '管理订阅偏好' : 'Manage Preferences'}
                </a>
                &nbsp;&middot;&nbsp;
                <a href="${escapeEmailHtml(params.unsubUrl)}" style="color:#71717a;text-decoration:underline;">
                  ${isZh ? '一键退订' : 'Unsubscribe'}
                </a>
              </div>
              <div style="margin-top:6px;">
                Sent by ${escapeEmailHtml(params.brandName)} &middot; <a href="${escapeEmailHtml(safeOrigin)}/" style="color:#71717a;">${escapeEmailHtml(safeOrigin)}</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${params.brandName} — ${freqLabel} (${dateTag})`,
    `${isZh ? '订阅主题' : 'Topics'}: ${topicLabels.join(', ')}`,
    '',
    ...params.prompts.map((item, idx) => {
      const title = isZh ? item.t || item.te : item.te || item.t;
      return `${idx + 1}. ${title} [${item.m || 'nano-banana-3'}]\n   ${item.d}\n   ${safeOrigin}/prompt/${encodeURIComponent(item.id)}`;
    }),
    '',
    `${isZh ? '管理订阅偏好' : 'Manage Preferences'}: ${params.manageUrl}`,
    `${isZh ? '一键退订' : 'Unsubscribe'}: ${params.unsubUrl}`,
  ];

  return { subject, html, text: textLines.join('\n') };
}
