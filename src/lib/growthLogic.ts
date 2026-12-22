import type { PromptCase } from '../types/case';
import { getCurrentSiteBrand, resolveSiteBrand } from './siteBrand';

export type MemberPlan = 'free' | 'pro' | 'studio';
export type BillingInterval = 'monthly' | 'yearly' | 'annual';

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'sharklasers.com',
  'trashmail.com',
  'dispostable.com',
  'fakeinbox.com',
  'getnada.com',
  'maildrop.cc',
  'throwawaymail.com',
]);

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  reason?: 'empty' | 'invalid_format' | 'disposable_domain';
}

export function validateEmail(raw: string): EmailValidationResult {
  const normalized = String(raw || '').trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized: '', reason: 'empty' };
  }
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return { valid: false, normalized, reason: 'invalid_format' };
  }
  const domain = normalized.split('@')[1] || '';
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return { valid: false, normalized, reason: 'disposable_domain' };
  }
  return { valid: true, normalized };
}

export interface PlanEntitlements {
  plan: MemberPlan;
  maxBookmarks: number | null; // null = unlimited
  canBatchExport: boolean;
  maxExportRows: number;
  apiMonthlyQuota: number;
  seats: number;
  monthlyUsd: number;
  annualUsd: number;
}

export const PLAN_ENTITLEMENTS: Record<MemberPlan, PlanEntitlements> = {
  free: {
    plan: 'free',
    maxBookmarks: 50,
    canBatchExport: false,
    maxExportRows: 0,
    apiMonthlyQuota: 0,
    seats: 1,
    monthlyUsd: 0,
    annualUsd: 0,
  },
  pro: {
    plan: 'pro',
    maxBookmarks: null,
    canBatchExport: true,
    maxExportRows: 1000,
    apiMonthlyQuota: 1000,
    seats: 1,
    monthlyUsd: 8,
    annualUsd: 72,
  },
  studio: {
    plan: 'studio',
    maxBookmarks: null,
    canBatchExport: true,
    maxExportRows: 10000,
    apiMonthlyQuota: 10000,
    seats: 5,
    monthlyUsd: 24,
    annualUsd: 216,
  },
};

export function getPlanEntitlements(plan: string | undefined | null): PlanEntitlements {
  if (plan === 'pro') return PLAN_ENTITLEMENTS.pro;
  if (plan === 'studio') return PLAN_ENTITLEMENTS.studio;
  return PLAN_ENTITLEMENTS.free;
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Neutralize spreadsheet formula injection (CWE-1236)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatPromptsAsCsv(
  cases: Array<
    Pick<
      PromptCase,
      'id' | 'titleZh' | 'titleEn' | 'model' | 'aspectRatio' | 'resolution' | 'promptText'
    > & { categorySlug?: string; sourceUrl?: string; imageUrl?: string }
  >,
  origin = getCurrentSiteBrand().origin,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const header = [
    'id',
    'title_zh',
    'title_en',
    'model',
    'aspect_ratio',
    'resolution',
    'prompt_text',
    'permalink',
    'image_url',
  ];
  const rows = cases.map((item) => [
    item.id,
    item.titleZh,
    item.titleEn,
    item.model,
    item.aspectRatio,
    item.resolution,
    item.promptText,
    `${cleanOrigin}/prompt/${encodeURIComponent(item.id)}`,
    item.imageUrl || `${cleanOrigin}/og/p/${encodeURIComponent(item.id)}.svg`,
  ]);
  // UTF-8 BOM (\uFEFF) ensures Chinese characters open cleanly in Microsoft Excel
  return (
    '\uFEFF' +
    [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  );
}

export interface SocialShareLinks {
  permalink: string;
  xUrl: string;
  pinterestUrl: string;
  weiboUrl: string;
}

export function buildSocialShareUrls(
  promptId: string,
  title: string,
  imageUrl?: string,
  origin = getCurrentSiteBrand().origin,
): SocialShareLinks {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const brandName = resolveSiteBrand(cleanOrigin).brandName;
  const permalink = `${cleanOrigin}/prompt/${encodeURIComponent(promptId)}`;
  const shareText = `${title} — Nano Banana Prompt on ${brandName}`;
  const media =
    imageUrl && imageUrl.startsWith('https://')
      ? imageUrl
      : imageUrl && imageUrl.startsWith('/')
        ? `${cleanOrigin}${imageUrl}`
        : `${cleanOrigin}/og/p/${encodeURIComponent(promptId)}.svg`;

  return {
    permalink,
    xUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(permalink)}&hashtags=NanoBanana,AIPrompts`,
    pinterestUrl: `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(permalink)}&media=${encodeURIComponent(media)}&description=${encodeURIComponent(shareText)}`,
    weiboUrl: `https://service.weibo.com/share/share.php?url=${encodeURIComponent(permalink)}&title=${encodeURIComponent(shareText)}&pic=${encodeURIComponent(media)}`,
  };
}
