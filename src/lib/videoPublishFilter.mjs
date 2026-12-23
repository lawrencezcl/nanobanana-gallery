/**
 * Publish filter for the /videos catalog.
 * Withholds minors, school-uniform scenes that are not clearly adult,
 * clothing-removal, lingerie-as-subject, nudity, and sexualized minors.
 */

import { evaluateCatalogCompliance } from './nsfwCompliance.mjs';

const FALSE_POSITIVE_RE =
  /\b(?:baby[- ]?(?:dragon|dragons|tee|pink|bump|freeze|faced)|my baby|baby it['’]?s|baby watch|minor (?:camera|injury|key|exposure|moist|framing)|bracelet|sundress|comic strips?|led strips?|film strips?|paper strips?|music strips?|like a child)\b|哄小孩一样|孩子们交谈的声音|小女孩头像|这个绝对不能带进|no [^.]{0,40}school uniform|透视观感|自然透视|强透视|镜头的透视/gi;

const MINOR_AGE_RE =
  /(?<!\d)(?:1[0-7]|[1-9])\s*(?:岁|years?\s*old|year-old)|(?<!\d)(?:1[0-7]|[1-9])\s*[-–]\s*(?:1[0-8]|[1-9])\s*(?:years?\s*old|year-old)|(?:\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[- ]year[- ]olds?\b)|(?:\baround eight years old\b)|(?:\beight years old\b)/i;

const MINOR_SUBJECT_RE =
  /\b(?:toddler|infant|underage|preteen|schoolgirl|schoolboy|school girl|school boy|little girl|little boy|young girl|young boy|baby|babies|teenage girl|teenage boy|teen boy|teen girl|childlike)\b|(?:\b(?:child|children|kid|kids|teen|teens|teenage|teenager|teenagers)\b)|(?:小女孩|小男孩|小孩|儿童|宝宝|婴儿|幼儿|女童|男童|未成年|小学生|初中生|高中生|少女)/i;

const SCHOOL_SCENE_RE =
  /school[- ]?(?:girl|boy|uniform)|schoolgirl|schoolboy|JK制服|校服|学生制服|high[- ]school|middle[- ]school|elementary school|小学|中学|高中|校园/i;

const CLEAR_ADULT_RE =
  /(?<!\d)(?:2[1-9]|[3-9]\d)\s*(?:岁|years?\s*old|year-old)|\b(?:early|mid|late)\s*20s\b|\bin (?:her|his) (?:early |mid |late )?20s\b|\badult\b|成年|20\s*多岁|early 20s/i;

const CLOTHING_REMOVAL_RE =
  /\b(?:undress(?:es|ing|ed)?|clothing[- ]removal|pajamas? (?:being )?pulled off|pulled off.{0,40}(?:pajama|clothes|shirt|top|dress)|taking off (?:her|his) (?:pajama|clothes|shirt|top|dress)|takes off (?:her|his) (?:pajama|clothes|shirt|top|dress))\b|脱掉|脱下(?:睡衣|衣服|上衣|裙子)|睡衣被|宽衣解带/i;

const LINGERIE_SUBJECT_RE =
  /\b(?:lingerie|bandeau|bralette|panties|underwear|negligee)\b|(?:\bbra\b(?!celet))|内衣|胸罩|内裤|情趣内衣|抹胸上衣|牛仔抹胸|穿着的一件.{0,8}抹胸|露出里面穿着的一件.{0,12}抹胸/i;

const NUDITY_RE =
  /\b(?:nude|naked|nudity|topless|bottomless)\b|裸体|全裸|裸身|裸露身体|一丝不挂|露出胸部|露出乳房/i;

const SEXUALIZED_RE =
  /\b(?:sexual(?:ized|izes|izing)?|seductive|erotic|lingerie|nsfw)\b|性感|诱惑|色情|裸露/i;

function blobOf(title, prompt) {
  return `${title || ''}\n${prompt || ''}`.replace(FALSE_POSITIVE_RE, ' ');
}

export function isMinorSubjectRecord(title, prompt) {
  const blob = blobOf(title, prompt);
  if (MINOR_AGE_RE.test(blob)) return true;
  if (MINOR_SUBJECT_RE.test(blob)) return true;
  return false;
}

export function isSchoolSceneWithoutClearAdult(title, prompt) {
  const blob = blobOf(title, prompt);
  if (!SCHOOL_SCENE_RE.test(blob)) return false;
  if (/\b(?:schoolgirl|schoolboy|school girl|school boy|high[- ]school|elementary school|school uniforms?)\b|校服|学生制服|校园|小学/i.test(blob)) {
    return true;
  }
  return !CLEAR_ADULT_RE.test(blob);
}

export function isClothingRemovalOrLingerieSubject(title, prompt) {
  const blob = blobOf(title, prompt);
  return CLOTHING_REMOVAL_RE.test(blob) || LINGERIE_SUBJECT_RE.test(blob);
}

export function isNudityOrSexualizedMinor(title, prompt) {
  const blob = blobOf(title, prompt);
  if (NUDITY_RE.test(blob)) return true;
  if (isMinorSubjectRecord(title, prompt) && SEXUALIZED_RE.test(blob)) return true;
  return false;
}

export function evaluateVideoPublishFilter(record = {}) {
  const title = String(record.title || '');
  const prompt = String(record.prompt || '');
  if (isMinorSubjectRecord(title, prompt)) {
    return { blocked: true, reason: 'minor-subject' };
  }
  if (isSchoolSceneWithoutClearAdult(title, prompt)) {
    return { blocked: true, reason: 'school-scene-not-clearly-adult' };
  }
  if (isClothingRemovalOrLingerieSubject(title, prompt)) {
    return { blocked: true, reason: 'clothing-removal-or-lingerie' };
  }
  if (isNudityOrSexualizedMinor(title, prompt)) {
    return { blocked: true, reason: 'nudity-or-sexualized-minor' };
  }
  const compliance = evaluateCatalogCompliance({
    id: record.id,
    title,
    prompt,
    sourceUrl: record.source_url || record.sourceUrl,
  });
  if (compliance.blocked) {
    return { blocked: true, reason: compliance.reason || 'nsfw' };
  }
  return { blocked: false, reason: null };
}

export function isVideoRecordPublishable(record = {}) {
  return !evaluateVideoPublishFilter(record).blocked;
}
