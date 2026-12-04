// Language helpers: tell Hebrew from Latin (English) text.
// Used to pick the right voice and the right reading direction.

export const HEB_RE = /[֐-׿יִ-ﭏ]/;
export const HEB_LETTER_RE = /[א-ת]/g;
export const LATIN_RE = /[A-Za-zÀ-ɏ]/;
const LATIN_LETTER_G = /[A-Za-zÀ-ɏ]/g;

export const hasHebrew = (s) => HEB_RE.test(s);
export const hasLatin = (s) => LATIN_RE.test(s);

/** Language of a single word: 'he', 'en', or null for numbers and punctuation. */
export function wordLang(word) {
  if (HEB_RE.test(word)) return 'he';
  if (LATIN_RE.test(word)) return 'en';
  return null;
}

/** Main language of a longer text. Hebrew wins ties, since that is the app's home language. */
export function dominantLang(text) {
  const he = (text.match(HEB_LETTER_RE) || []).length;
  const en = (text.match(LATIN_LETTER_G) || []).length;
  if (he === 0 && en === 0) return 'he';
  return he * 2 >= en ? 'he' : 'en';
}
