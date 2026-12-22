import type { PromptCase } from '../types/case';
import { evaluateCatalogCompliance } from './nsfwCompliance';

/**
 * Computes Hamming distance between two 16-character hexadecimal 64-bit hashes.
 */
export function hammingDistanceHex(hashA: string, hashB: string): number {
  const a = hashA.trim().toLowerCase().padStart(16, '0').slice(0, 16);
  const b = hashB.trim().toLowerCase().padStart(16, '0').slice(0, 16);
  let dist = 0;
  for (let i = 0; i < 16; i += 4) {
    const valA = parseInt(a.slice(i, i + 4), 16);
    const valB = parseInt(b.slice(i, i + 4), 16);
    if (Number.isNaN(valA) || Number.isNaN(valB)) {
      return 64;
    }
    let xor = valA ^ valB;
    while (xor !== 0) {
      dist += xor & 1;
      xor >>>= 1;
    }
  }
  return dist;
}

/**
 * Tokenizes mixed Chinese / English prompts into normalized Latin words and CJK bigrams.
 */
export function tokenizePrompt(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .trim();

  const tokens: string[] = [];

  // Extract Latin/numeric words
  const latinMatches = normalized.match(/[a-z0-9]{2,}/g);
  if (latinMatches) {
    tokens.push(...latinMatches);
  }

  // Extract CJK character bigrams (and single chars if short)
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      if (run.length === 1) {
        tokens.push(run);
      } else {
        for (let i = 0; i < run.length - 1; i++) {
          tokens.push(run.slice(i, i + 2));
        }
      }
    }
  }

  return tokens;
}

/**
 * Deterministic 64-bit FNV-1a hash returning two 32-bit unsigned ints for SimHash.
 */
function fnv1a64(token: string): [number, number] {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i * 31) & 0xff;
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return [h1 >>> 0, h2 >>> 0];
}

/**
 * Computes a deterministic 64-bit SimHash encoded as a 16-char lowercase hex string.
 */
export function computeSimHash64(text: string): string {
  const tokens = tokenizePrompt(text);
  if (tokens.length === 0) {
    return '0000000000000000';
  }

  const weights = new Int32Array(64);
  for (const token of tokens) {
    const [hi, lo] = fnv1a64(token);
    for (let bit = 0; bit < 32; bit++) {
      weights[bit] += (hi >>> bit) & 1 ? 1 : -1;
      weights[bit + 32] += (lo >>> bit) & 1 ? 1 : -1;
    }
  }

  let hiOut = 0;
  let loOut = 0;
  for (let bit = 0; bit < 32; bit++) {
    if (weights[bit] > 0) hiOut = (hiOut | (1 << bit)) >>> 0;
    if (weights[bit + 32] > 0) loOut = (loOut | (1 << bit)) >>> 0;
  }

  return hiOut.toString(16).padStart(8, '0') + loOut.toString(16).padStart(8, '0');
}

export interface DraftCaseInput {
  promptText: string;
  width: number;
  height: number;
  phash: string;
  sourceUrl?: string;
  title?: string;
  imageUrl?: string;
  id?: string;
}

export interface QualityGateResult {
  passed: boolean;
  reasons: string[];
}

/**
 * Applies the Spec §4.2 / §4.3 Quality Gate:
 * - Must contain non-empty prompt (>= 12 chars)
 * - Image long edge must be >= 768px
 * - Must pass basic NSFW keyword screening
 */
export function evaluateQualityGate(draft: DraftCaseInput): QualityGateResult {
  const reasons: string[] = [];
  const prompt = (draft.promptText || '').trim();

  if (prompt.length < 12) {
    reasons.push('Prompt missing or too short (< 12 characters)');
  }

  const longEdge = Math.max(draft.width || 0, draft.height || 0);
  if (longEdge < 768) {
    reasons.push(`Resolution below 768px long edge (${longEdge}px)`);
  }

  const compliance = evaluateCatalogCompliance({
    id: draft.id,
    title: draft.title,
    promptText: prompt,
    imageUrl: draft.imageUrl,
    sourceUrl: draft.sourceUrl,
  });
  if (compliance.blocked) {
    reasons.push(`Blocked by NSFW screen (${compliance.reason || 'compliance'})`);
  }

  return {
    passed: reasons.length === 0,
    reasons,
  };
}

export interface DedupDecision {
  action: 'accept' | 'skip' | 'variant';
  variantOf?: string;
  reason: string;
  simhash: string;
}

/**
 * Dual-layer deduplication per Spec §4.4:
 * 1. Exact source URL match -> skip
 * 2. Image pHash Hamming <= 6 AND Prompt SimHash Hamming <= 3 -> skip (near-duplicate)
 * 3. Image pHash Hamming <= 6 AND Prompt SimHash Hamming > 3 -> keep as variant_of
 * 4. Prompt exact/SimHash Hamming <= 3 (different image) -> skip to prevent prompt spam
 */
export function checkDuplicate(
  draft: DraftCaseInput,
  existing: Pick<PromptCase, 'id' | 'phash' | 'promptText' | 'simhash' | 'source'>[],
): DedupDecision {
  const draftSimHash = computeSimHash64(draft.promptText);
  const normalizedDraftPrompt = draft.promptText.trim().toLowerCase();

  for (const item of existing) {
    if (draft.sourceUrl && item.source?.url && draft.sourceUrl === item.source.url) {
      return {
        action: 'skip',
        reason: `Exact source URL duplicate of ${item.id}`,
        simhash: draftSimHash,
      };
    }

    const imgDist = hammingDistanceHex(draft.phash, item.phash);
    const existingSimHash = item.simhash || computeSimHash64(item.promptText);
    const textDist = hammingDistanceHex(draftSimHash, existingSimHash);
    const isTextSame =
      normalizedDraftPrompt === item.promptText.trim().toLowerCase() || textDist <= 3;

    if (imgDist <= 6 && isTextSame) {
      return {
        action: 'skip',
        reason: `Visual & prompt duplicate of ${item.id} (pHash d=${imgDist}, SimHash d=${textDist})`,
        simhash: draftSimHash,
      };
    }

    if (imgDist <= 6 && !isTextSame) {
      return {
        action: 'variant',
        variantOf: item.id,
        reason: `Visual variant of ${item.id} with distinct prompt (pHash d=${imgDist}, SimHash d=${textDist})`,
        simhash: draftSimHash,
      };
    }

    if (isTextSame) {
      return {
        action: 'skip',
        reason: `Prompt near-duplicate of ${item.id} (SimHash d=${textDist})`,
        simhash: draftSimHash,
      };
    }
  }

  return {
    action: 'accept',
    reason: 'Unique case passed dual-layer pHash + SimHash check',
    simhash: draftSimHash,
  };
}
