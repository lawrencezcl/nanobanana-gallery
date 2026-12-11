export type Language = 'zh' | 'en';

export type NanoModel =
  | 'nano-banana-3'
  | 'nano-banana-pro'
  | 'nano-banana-2.1'
  | 'unknown';

export type CaseStatus = 'pending' | 'reviewed' | 'published' | 'archived';

export type SourceType = 'github' | 'prompt_site' | 'social';

export type AspectRatio = '1:1' | '3:4' | '4:3' | '16:9' | '9:16';

export type ResolutionTier = '1K' | '2K' | '4K' | '8K';

export type SortOption = 'latest' | 'popular' | 'random';

export type PromptContentType = 'ready_prompt' | 'template' | 'structured_prompt';

export type C2paVerificationStatus = 'verified' | 'present' | 'absent' | 'unknown';

export interface Category {
  id: number;
  slug: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  expectedShare: number; // percentage e.g. 15
  popularTags: string[];
}

export interface CaseSource {
  type: SourceType;
  siteName: string;
  url: string;
  author: string;
  capturedAt: string; // ISO string
  license?: string;
}

export interface PromptCase {
  id: string;
  titleZh: string;
  titleEn: string;
  imageUrl?: string; // local generated image path when available
  artworkPreset?: string; // bespoke SVG vector preset id for NB3 native SVG/design cases
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  resolution: ResolutionTier;
  phash: string; // 16-char hex (64-bit perceptual hash)
  simhash?: string; // 16-char hex (64-bit prompt SimHash)
  promptText: string;
  promptZhSummary?: string;
  promptLang: 'zh' | 'en' | 'mixed';
  contentType?: PromptContentType;
  placeholderCount?: number;
  categoryId: number;
  styleTags: string[];
  model: NanoModel;
  source: CaseSource;
  qualityScore: number; // 0-100
  status: CaseStatus;
  variantOf?: string | null;
  hasC2pa: boolean;
  c2paStatus?: C2paVerificationStatus;
  isSvgLayered?: boolean;
  views: number;
  copies: number;
  publishedAt: string;
  createdAt: string;
}

export interface SourceRunStat {
  source: string;
  type: SourceType;
  fetched: number;
  accepted: number;
  duplicates: number;
  failed: number;
}

export interface SyncRun {
  id: string;
  trigger: 'cron_4h' | 'cold_start' | 'manual';
  startedAt: string;
  durationSec: number;
  casesNew: number;
  casesVariant: number;
  casesDup: number;
  casesFiltered: number;
  successRate: number; // 0-100
  sourceStats: SourceRunStat[];
  errorTop: string[];
}

export interface FilterState {
  query: string;
  categorySlug: string | null;
  models: NanoModel[];
  aspectRatios: AspectRatio[];
  resolutions: ResolutionTier[];
  styleTags: string[];
  contentType?: PromptContentType | 'all';
  sort: SortOption;
  randomSeed?: number;
}

export interface TakedownRequest {
  id: string;
  caseId: string;
  reporterName: string;
  reporterEmail: string;
  sourceUrl: string;
  reason: string;
  submittedAt: string;
  slaDeadlineAt?: string;
  status: 'received' | 'reviewing' | 'action_required' | 'removed' | 'rejected' | 'appealed' | 'resolved';
}
