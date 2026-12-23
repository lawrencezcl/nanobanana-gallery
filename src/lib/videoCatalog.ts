import { evaluateCatalogCompliance } from './nsfwCompliance.mjs';

export const OWN_VIDEO_BASE_PATH = '/videos/own';
export const EXTERNAL_PAGE_SIZE = 12;
export const OWN_PAGE_SIZE = 12;

export interface OwnVideoRecord {
  id: string;
  series: string;
  title: string;
  filename: string;
  bytes: number;
  width: number;
  height: number;
  duration: number;
  prompt: string;
  sfw_status: string;
  sfw_note: string;
  videoSrc: string;
}

export interface ExternalVideoRecord {
  id: string;
  title: string;
  source_url: string;
  video_url: string | null;
  source_name: string;
  model: string;
  prompt: string;
  is_beauty: boolean;
  sfw_status: string;
  sfw_note: string;
}

export interface VideoCatalogManifest {
  ownCount: number;
  ownPublishedCount: number;
  externalSourceCount: number;
  externalPublishedCount: number;
  withheldExternalCount: number;
  ownVideoBasePath: string;
  generatedAt: string;
}

const MINOR_SUBJECT_RE =
  /(?<!\d)(?:1[0-7]|[1-9])\s*(?:岁|years?\s*old|year-old)\b|(?:\b(?:toddler|infant|underage|preteen|schoolgirl|schoolboy)\b)|(?:幼女|萝莉|小学生|初中生|高中生|未成年|女童|男童)/i;

const SHAO_NV_RE = /少女/;
const ADULT_AGE_RE =
  /(?<!\d)(?:1[89]|[2-9]\d)\s*(?:岁|years?\s*old|year-old)\b|成年|\badult\b/i;

export function ownVideoSrc(filename: string): string {
  const safe = filename.replace(/^.*[\\/]/, '').trim();
  return `${OWN_VIDEO_BASE_PATH}/${encodeURIComponent(safe)}`;
}

export function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s<>"]+$/i.test(value);
}

export function isMinorCodedVideoText(title: string, prompt: string): boolean {
  const blob = `${title}\n${prompt}`;
  if (MINOR_SUBJECT_RE.test(blob)) return true;
  if (SHAO_NV_RE.test(blob) && !ADULT_AGE_RE.test(blob)) return true;
  return false;
}

export function isVideoRecordPublishable(record: {
  id?: string;
  title?: string;
  prompt?: string;
  source_url?: string;
  sourceUrl?: string;
}): boolean {
  const title = String(record.title || '');
  const prompt = String(record.prompt || '');
  if (isMinorCodedVideoText(title, prompt)) return false;
  const compliance = evaluateCatalogCompliance({
    id: record.id,
    title,
    prompt,
    sourceUrl: record.source_url || record.sourceUrl,
  });
  return !compliance.blocked;
}

export function sanitizeExternalVideoUrl(videoUrl: unknown): string | null {
  if (videoUrl == null || videoUrl === '') return null;
  return isHttpsUrl(videoUrl) ? videoUrl : null;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const whole = Math.round(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function paginateItems<T>(items: T[], page: number, pageSize: number): T[] {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function pageCount(total: number, pageSize: number): number {
  if (total <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}
