import {
  isVideoRecordPublishable as evaluatePublishable,
  isMinorSubjectRecord,
} from './videoPublishFilter.mjs';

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

export function ownVideoSrc(filename: string): string {
  const safe = filename.replace(/^.*[\\/]/, '').trim();
  return `${OWN_VIDEO_BASE_PATH}/${encodeURIComponent(safe)}`;
}

export function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s<>"]+$/i.test(value);
}

export function isMinorCodedVideoText(title: string, prompt: string): boolean {
  return isMinorSubjectRecord(title, prompt);
}

export function isVideoRecordPublishable(record: {
  id?: string;
  title?: string;
  prompt?: string;
  source_url?: string;
  sourceUrl?: string;
}): boolean {
  return evaluatePublishable(record);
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
