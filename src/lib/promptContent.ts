import type { PromptContentType } from '../types/case';

export interface PromptContentClassification {
  contentType: PromptContentType;
  placeholders: string[];
  placeholderCount: number;
  isStructuredJson: boolean;
  jsonValid: boolean | null;
  formattedJson: string | null;
}

export interface PromptQualityFlags {
  emptyOrTooShort: boolean;
  overlong: boolean;
  hasPlaceholders: boolean;
  malformedJson: boolean;
  hasRawHtml: boolean;
  missingAuthor: boolean;
  missingSourceUrl: boolean;
  contentType: PromptContentType;
  placeholderCount: number;
}

const IGNORE_BRACKET_RE =
  /^\[(?:\d+(?::\d+)?|\d+(?:\.\d+)?(?:x|k|px|mm|%|s|fps)?|note|tip|ref|source|image|img|link|optional|a|b|c|x|y|z)\]$/i;

const PLACEHOLDER_PATTERNS: RegExp[] = [
  // Square brackets like [BRAND NAME], [PERSON'S FULL NAME], [Character Name], [主体名称]
  /\[([A-Za-z\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff _'’/:\-]{1,42})\]/g,
  // Double or single curly braces like {{subject}}, {BRAND_NAME}, {style} (only outside JSON objects)
  /\{\{([A-Za-z\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff _\-]{1,36})\}\}/g,
  /\{([A-Za-z_][A-Za-z0-9_ \-]{1,32})\}/g,
  // Angle brackets like <SUBJECT>, <BRAND_NAME> (exclude common HTML tags)
  /<([A-Z][A-Z0-9_ \-]{2,32})>/g,
];

const HTML_TAG_RE = /<\/?(?:div|span|p|br|script|style|iframe|img|table|tr|td|a|h[1-6]|ul|li)\b[^>]*>/i;

function looksLikeJsonPrompt(trimmed: string): boolean {
  if (!trimmed) return false;
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    return trimmed.includes(':') || trimmed.includes('","');
  }
  // Markdown fenced JSON block
  if (/^```json\s*[\r\n]/i.test(trimmed)) {
    return true;
  }
  return false;
}

function extractJsonBody(trimmed: string): string {
  const fenced = trimmed.match(/^```json\s*[\r\n]([\s\S]*?)```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function isLikelyTemplateToken(rawFull: string, inner: string, isJson: boolean): boolean {
  const cleanInner = inner.trim();
  if (cleanInner.length < 2 || cleanInner.length > 42) return false;
  if (IGNORE_BRACKET_RE.test(rawFull)) return false;

  // Exclude JSON keys/objects when scanning single `{...}`
  if (rawFull.startsWith('{') && !rawFull.startsWith('{{')) {
    if (isJson || cleanInner.includes(':') || cleanInner.includes('"')) return false;
    // Require uppercase, underscore, or multi-word placeholder hint for single braces
    if (!/[A-Z_]/.test(cleanInner) && !/\s/.test(cleanInner)) return false;
  }

  // Exclude aspect ratios, pure punctuation, or URLs
  if (/^https?:\/\//i.test(cleanInner) || /^\d+[:/x×]\d+$/i.test(cleanInner)) return false;

  // Square bracket tokens: avoid matching normal citations or lowercase mid-sentence prose unless clearly a slot
  if (rawFull.startsWith('[')) {
    const hasUppercaseOrSlotWord =
      /[A-Z]/.test(cleanInner) ||
      /[\u4e00-\u9fff]/.test(cleanInner) ||
      /\b(?:your|insert|enter|replace|name|brand|product|subject|character|text|title|color|style|object|logo|city|scene|person|topic|date|headline)\b/i.test(
        cleanInner,
      );
    if (!hasUppercaseOrSlotWord) return false;
    // Skip very long phrases (> 6 words) which are usually editorial notes, not slots
    if (cleanInner.split(/\s+/).length > 6) return false;
  }

  return true;
}

/**
 * Classifies a prompt into `ready_prompt`, `template`, or `structured_prompt`,
 * extracts unique variable placeholder tokens, and validates structured JSON prompts.
 */
export function classifyPromptContent(promptText: string): PromptContentClassification {
  const raw = String(promptText ?? '');
  const trimmed = raw.trim();
  const isStructuredJson = looksLikeJsonPrompt(trimmed);

  let jsonValid: boolean | null = null;
  let formattedJson: string | null = null;
  if (isStructuredJson) {
    try {
      const parsed = JSON.parse(extractJsonBody(trimmed));
      jsonValid = true;
      formattedJson = JSON.stringify(parsed, null, 2);
    } catch {
      jsonValid = false;
      formattedJson = null;
    }
  }

  const seen = new Set<string>();
  const placeholders: string[] = [];

  for (const pattern of PLACEHOLDER_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(raw)) !== null) {
      const fullToken = match[0];
      const inner = match[1] || '';
      if (!isLikelyTemplateToken(fullToken, inner, isStructuredJson)) continue;
      if (!seen.has(fullToken)) {
        seen.add(fullToken);
        placeholders.push(fullToken);
        if (placeholders.length >= 16) break;
      }
    }
    if (placeholders.length >= 16) break;
  }

  let contentType: PromptContentType = 'ready_prompt';
  if (isStructuredJson) {
    contentType = 'structured_prompt';
  } else if (placeholders.length > 0) {
    contentType = 'template';
  }

  return {
    contentType,
    placeholders,
    placeholderCount: placeholders.length,
    isStructuredJson,
    jsonValid,
    formattedJson,
  };
}

/**
 * Replaces user-supplied placeholder values while preserving exact line breaks and
 * leaving any unfilled placeholders untouched.
 */
export function fillPromptPlaceholders(
  promptText: string,
  values: Record<string, string>,
): { text: string; filledCount: number } {
  let output = String(promptText ?? '');
  let filledCount = 0;

  for (const [token, val] of Object.entries(values)) {
    const replacement = typeof val === 'string' ? val.trim() : '';
    if (!token || !replacement) continue;
    if (output.includes(token)) {
      output = output.split(token).join(replacement);
      filledCount += 1;
    }
  }

  return { text: output, filledCount };
}

/**
 * Computes transparent quality & completeness flags for a prompt record without
 * mutating or auto-deleting public records.
 */
export function auditPromptQuality(input: {
  promptText: string;
  author?: string;
  sourceUrl?: string;
}): PromptQualityFlags {
  const text = String(input.promptText ?? '').trim();
  const classification = classifyPromptContent(text);
  const author = String(input.author ?? '').trim();
  const sourceUrl = String(input.sourceUrl ?? '').trim();

  return {
    emptyOrTooShort: text.length < 18,
    overlong: text.length > 6000,
    hasPlaceholders: classification.placeholderCount > 0,
    malformedJson: classification.isStructuredJson && classification.jsonValid === false,
    hasRawHtml: HTML_TAG_RE.test(text),
    missingAuthor: !author || /^unknown$/i.test(author),
    missingSourceUrl: !/^https:\/\/[^\s<>"]+$/.test(sourceUrl),
    contentType: classification.contentType,
    placeholderCount: classification.placeholderCount,
  };
}
