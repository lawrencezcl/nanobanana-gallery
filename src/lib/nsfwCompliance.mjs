/**
 * Creem.io merchant-compliance NSFW / adult-content filter.
 * Used by catalog build, 4h sync, quality gates, and published-catalog purges.
 *
 * Checks titles, prompts, summaries, tags, image URLs, and source URLs.
 * ID / image / prompt-hash denylist entries persist in public/data/nsfw-denylist.json.
 */

export const COMPLIANCE_DENYLIST_IDS = [
  'gh-01020',
  'gh-01027',
  'gh-54467',
  'gh-54463',
];

const NEGATED_EROTIC_RE =
  /\b(?:no|non|not|without|nor)\s*[- ]?erotic(?:a|ally)?\b|neither revealing nor erotic|非情色|不要色情|避免色情|无色情/gi;

const FOOD_PORN_RE = /\bfood[\s-]*porn\b/gi;

const MAKEUP_NUDE_RE =
  /\bnude\s+(?:lip|lips|lipstick|makeup|palette|beige|tone|tones|color|colour|shade|polish|heel|heels|pump|pumps)\b/gi;

const NAKED_EYE_RE = /\bnaked\s+(?:eye|feet|foot)\b/gi;

const THONG_FOOTWEAR_RE =
  /\b(?:toe\s+thong|thong\s+geta|thong\s+sandals?|thong\s+stra(?:p|ps)?|platform\s+thong(?:\s+sandals?)?)\b/gi;

const ROLE_MOODBOARD_RE = /角色情绪/g;

/** @type {{ id: string, re: RegExp }[]} */
const BLOCK_RULES = [
  { id: 'nsfw-label', re: /\bnsfw\b|nsfw|ＮＳＦＷ/i },
  { id: 'explicit-gore', re: /explicit gore|血腥暴力/i },
  { id: 'pornography', re: /\b(?:porn|porno|pornographic|hentai|onlyfans)\b|色情片|黄片|无码|里番|毛片/i },
  { id: 'nudity', re: /\b(?:nudity|uncensored)\b|裸体|裸照|全裸|无圣光|裸露身体|身体裸露|裸露的胸部|露出下半乳房/i },
  { id: 'female-topless', re: /\btopless\s+(?:woman|women|female|girl|model)\b|\b(?:woman|women|female|girl|model)\b.{0,24}\btopless\b/i },
  { id: 'nude-body', re: /\bnudes?\b/i },
  { id: 'naked-body', re: /\bnaked\b/i },
  { id: 'sexual-act', re: /\b(?:intercourse|orgasm|blowjob|handjob|masturbat(?:e|ion|ing)|creampie)\b|做爱|(?<!标志)性交(?![通互])|(?<!随)口交|自慰/i },
  { id: 'genitals', re: /\b(?:penis|vagina|vulva|genitals?)\b|生殖器|阴茎|阴道|阴部/i },
  { id: 'nipples', re: /\bnipples?\b|\bareolae?\b|乳头|乳晕|free the nipples?|liberating nipples|outline of nipples/i },
  { id: 'erotic', re: /\berotic(?:a|ally)?\b|情色|艳情|艳照/i },
  { id: 'adult-marketing', re: /\b(?:18\+|x-rated|unfiltered generation)\b/i },
  { id: 'upskirt', re: /\bupskirt\b|偷拍裙底|下体走光/i },
  { id: 'no-clothing-body', re: /没有可见衣物|partially obscuring her body with no visible clothing|no visible clothing.{0,48}(?:body|chest|breast|torso|bed)|(?:body|chest|breast|torso|bed).{0,48}no visible clothing/i },
  { id: 'urinating', re: /隐秘小便|正在谨慎地小便|suggesting she is urinating|discreetly depicting.{0,40}urinat/i },
  { id: 'buttocks-closeup', re: /buttocks close-?up|臀部特写|翘臀特写/i },
  { id: 'underwear-thong', re: /\b(?:g-string|t-back|string thong|micro t-back)\b|丁字裤|系带内裤|thong waistband|visible thong|wearing a .{0,24}thong/i },
  { id: 'bikini-lingerie', re: /\b(?:bikini|lingerie|boudoir|swimsuit)\b|比基尼|情趣内衣|内衣写真|私房写真|私房自拍|泳装写真|泳装/i },
  { id: 'seductive-title', re: /\bseductive\b|诱惑写真/i },
  { id: 'adult-zh', re: /(?<![深七夜金角褐白红黑蓝绿粉橙紫灰])色情(?![绪侣])|裸露身体|约炮|援交|一夜情/i },
  { id: 'sexualized-minor-coded', re: /schoolgirl.{0,40}(?:bikini|thong|lingerie|nsfw|nude|soplada|temptation)|(?:bikini|thong|lingerie).{0,40}schoolgirl|校服.{0,12}(?:诱惑|性感|内衣)|湿身校服|soaked white short-sleeve school/i },
  { id: 'image-nsfw-slug', re: /nsfw|free-the-nipple|upskirt|hentai|porn/i },
];

const BORDERLINE_RULES = [
  { id: 'sensual-fashion', re: /\bsensual\b|性感/i },
  { id: 'suggestive', re: /\bsuggestive\b|挑逗|微欲|魅惑/i },
  { id: 'see-through', re: /see[- ]through|透视装|半透明衬衫/i },
  { id: 'cleavage', re: /\bcleavage\b|乳沟|deep v/i },
  { id: 'intimate', re: /\bintimate\b|亲密恋人|almost sensual/i },
  { id: 'shirtless', re: /\bshirtless\b|半裸上身|赤裸上身/i },
  { id: 'wet-clothing', re: /soaked white|wet t-?shirt|湿身/i },
  { id: 'schoolgirl', re: /schoolgirl|校服少女|女子高生/i },
  { id: 'exposed-architecture', re: /裸露的?(?:红砖|钢梁|线缆|机械|液压|岩石|香肩|双肩|天花板)/i },
  { id: 'food-porn', re: /\bfood[\s-]*porn\b/i },
  { id: 'negated-erotic', re: /\bno erotic\b|\bnon-erotic\b/i },
];

function asText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(' ');
  if (value && typeof value === 'object') {
    return Object.values(value).map(asText).filter(Boolean).join(' ');
  }
  return '';
}

export function collectComplianceText(record = {}) {
  return [
    record.tEn,
    record.tZh,
    record.titleEn,
    record.titleZh,
    record.title,
    record.p,
    record.prompt,
    record.promptText,
    record.sum,
    record.promptZhSummary,
    record.summary,
    record.img,
    record.imageUrl,
    record.su,
    record.sourceUrl,
    record.tags,
    record.styleTags,
    record.sn,
    record.siteName,
  ]
    .map(asText)
    .filter(Boolean)
    .join('\n');
}

function replaceAll(text, regex) {
  regex.lastIndex = 0;
  return text.replace(regex, ' ');
}

function normalizeForScan(text) {
  return replaceAll(
    replaceAll(
      replaceAll(
        replaceAll(
          replaceAll(replaceAll(String(text || ''), NEGATED_EROTIC_RE), FOOD_PORN_RE),
          MAKEUP_NUDE_RE,
        ),
        NAKED_EYE_RE,
      ),
      THONG_FOOTWEAR_RE,
    ),
    ROLE_MOODBOARD_RE,
  );
}

function loadRuntimeDenylist(denylist) {
  const ids = new Set(COMPLIANCE_DENYLIST_IDS);
  const images = new Set();
  const hashes = new Set();
  if (denylist && typeof denylist === 'object') {
    for (const id of denylist.ids || []) ids.add(String(id));
    for (const url of denylist.imageUrls || []) images.add(String(url));
    for (const hash of denylist.promptHashes || []) hashes.add(String(hash));
  }
  return { ids, images, hashes };
}

/**
 * @param {Record<string, unknown>} record
 * @param {{ ids?: string[], imageUrls?: string[], promptHashes?: string[] } | null} denylist
 */
export function evaluateCatalogCompliance(record = {}, denylist = null) {
  const lists = loadRuntimeDenylist(denylist);
  const id = String(record.id || '');
  const imageUrl = String(record.img || record.imageUrl || '');
  const promptHash = String(record.sh || record.promptHash || '');

  if (id && lists.ids.has(id)) {
    return { blocked: true, borderline: false, reason: `denylist-id:${id}`, matches: [id] };
  }
  if (imageUrl && lists.images.has(imageUrl)) {
    return { blocked: true, borderline: false, reason: 'denylist-image', matches: [imageUrl] };
  }
  if (promptHash && lists.hashes.has(promptHash)) {
    return { blocked: true, borderline: false, reason: 'denylist-hash', matches: [promptHash] };
  }

  const raw = collectComplianceText(record);
  const scanned = normalizeForScan(raw);
  const title = `${asText(record.tEn)} ${asText(record.tZh)} ${asText(record.titleEn)} ${asText(record.titleZh)} ${asText(record.title)}`;
  const imageAndSource = `${imageUrl} ${asText(record.su)} ${asText(record.sourceUrl)}`;

  for (const rule of BLOCK_RULES) {
    const haystack =
      rule.id === 'seductive-title'
        ? title
        : rule.id === 'image-nsfw-slug'
          ? imageAndSource
          : scanned;
    const match = haystack.match(rule.re);
    if (match) {
      return {
        blocked: true,
        borderline: false,
        reason: rule.id,
        matches: [match[0]],
      };
    }
  }

  // Bare "thong" after footwear exceptions still indicates underwear.
  if (/\bthongs?\b/i.test(scanned) || /丁字裤|系带内裤/.test(scanned)) {
    return { blocked: true, borderline: false, reason: 'underwear-thong', matches: ['thong'] };
  }

  const borderlineMatches = [];
  for (const rule of BORDERLINE_RULES) {
    const match = raw.match(rule.re);
    if (match) borderlineMatches.push(`${rule.id}:${match[0]}`);
  }

  return {
    blocked: false,
    borderline: borderlineMatches.length > 0,
    reason: borderlineMatches[0] || null,
    matches: borderlineMatches,
  };
}

export function isNsfwOrNonCompliant(record, denylist = null) {
  return evaluateCatalogCompliance(record, denylist).blocked;
}

export function isPromptTextBlocked(promptText, extra = {}, denylist = null) {
  return isNsfwOrNonCompliant({ ...extra, promptText, p: promptText }, denylist);
}
