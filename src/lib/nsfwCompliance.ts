export {
  COMPLIANCE_DENYLIST_IDS,
  collectComplianceText,
  evaluateCatalogCompliance,
  isNsfwOrNonCompliant,
  isPromptTextBlocked,
} from './nsfwCompliance.mjs';

export interface CatalogComplianceRecord {
  id?: string;
  tEn?: string;
  tZh?: string;
  titleEn?: string;
  titleZh?: string;
  title?: string;
  p?: string;
  prompt?: string;
  promptText?: string;
  sum?: string;
  promptZhSummary?: string;
  summary?: string;
  img?: string;
  imageUrl?: string;
  su?: string;
  sourceUrl?: string;
  tags?: string[];
  styleTags?: string[];
  sn?: string;
  siteName?: string;
  sh?: string;
  promptHash?: string;
}

export interface ComplianceDenylist {
  ids?: string[];
  imageUrls?: string[];
  promptHashes?: string[];
}

export interface CatalogComplianceResult {
  blocked: boolean;
  borderline: boolean;
  reason: string | null;
  matches: string[];
}
