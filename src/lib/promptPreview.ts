/**
 * Converts raw prompt strings (including structured JSON prompt templates
 * harvested from open-source repositories) into clean, editorial preview copy
 * suitable for gallery cards and hero captions.
 */

const PRIORITY_JSON_KEYS = [
  'prompt',
  'main_prompt',
  'positive_prompt',
  'description',
  'summary',
  'scene',
  'subject',
  'template_name',
  'title',
  'concept',
  'style',
  'composition',
  'lighting',
];

function stripFormatting(raw: string): string {
  return raw
    .replace(/```[a-zA-Z0-9_-]*\s*/g, '')
    .replace(/```/g, '')
    .replace(/^\s*(prompt|提示词|description)\s*[:：]\s*/i, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function collectStringsFromObject(obj: unknown, depth = 0, out: string[] = []): string[] {
  if (depth > 3 || out.length >= 6 || obj == null) return out;

  if (typeof obj === 'string') {
    const cleaned = stripFormatting(obj);
    if (cleaned.length >= 3 && !/^https?:\/\//i.test(cleaned)) {
      out.push(cleaned);
    }
    return out;
  }

  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (out.length >= 6) break;
      collectStringsFromObject(item, depth + 1, out);
    }
    return out;
  }

  if (typeof obj === 'object') {
    const record = obj as Record<string, unknown>;
    const visited = new Set<string>();

    // First extract high-signal prompt keys in priority order
    for (const key of PRIORITY_JSON_KEYS) {
      if (key in record && out.length < 6) {
        visited.add(key);
        collectStringsFromObject(record[key], depth + 1, out);
      }
    }

    // Fallback to remaining keys if nothing high-signal was found
    if (out.length === 0) {
      for (const [key, val] of Object.entries(record)) {
        if (visited.has(key) || out.length >= 4) continue;
        if (/^(id|version|seed|steps|cfg|width|height|ratio|aspect|url|image|model)$/i.test(key)) {
          continue;
        }
        collectStringsFromObject(val, depth + 1, out);
      }
    }
  }

  return out;
}

function extractFromMalformedJson(raw: string): string | null {
  const parts: string[] = [];
  const regex = /"([a-zA-Z0-9_ -]{2,32})"\s*:\s*"((?:\\.|[^"\\]){3,240})"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null && parts.length < 4) {
    const key = match[1].toLowerCase().trim();
    const val = match[2].replace(/\\"/g, '"').replace(/\\n/g, ' ').trim();
    if (/^(id|version|seed|url|image|aspect_ratio|resolution|model)$/.test(key)) continue;
    if (val.length >= 3 && !/^https?:\/\//i.test(val)) {
      parts.push(val);
    }
  }
  return parts.length > 0 ? parts.join(' — ') : null;
}

function looksLikeJson(text: string): boolean {
  const trimmed = text.trim();
  return (
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    /^```json/i.test(trimmed) ||
    /^"\w+"\s*:\s*/.test(trimmed)
  );
}

export function formatReadablePromptPreview(promptText: string, summary?: string): string {
  const preferredSummary = summary ? stripFormatting(summary) : '';
  if (preferredSummary.length >= 6 && !looksLikeJson(preferredSummary)) {
    return preferredSummary;
  }

  const cleaned = stripFormatting(promptText || '');
  if (!cleaned) return '';

  if (looksLikeJson(cleaned)) {
    try {
      const parsed = JSON.parse(cleaned) as unknown;
      const pieces = collectStringsFromObject(parsed);
      if (pieces.length > 0) {
        return Array.from(new Set(pieces)).join(' · ');
      }
    } catch {
      const salvaged = extractFromMalformedJson(cleaned);
      if (salvaged) return salvaged;
    }

    // Last-resort cleanup of braces/quotes so cards never show raw JSON syntax
    return cleaned
      .replace(/[{}\[\]"]/g, ' ')
      .replace(/\s*:\s*/g, ': ')
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return cleaned;
}
