// Turns one sentence of tokens into spoken "parts". A part is a stretch in one language,
// spoken with one voice. Each part keeps a map from character positions back to tokens,
// so the word being spoken can be highlighted.
//
// part: { lang, text, map: [{ start, end, ti }] }

import { speakLatex } from '../math/latex-speech.js';

const NOISE_RE = /[*#_`|~^•▪►✓✔❖◆■□●○▶◀→←↔⇒\[\]{}<>]/g;

export function cleanSpeech(s) {
  return s.replace(NOISE_RE, ' ').replace(/[—–]/g, ', ').replace(/\s+/g, ' ').trim();
}

/**
 * @param tokens   all tokens of the document
 * @param sent     { start, end } token range
 * @param fromTi   first token to speak (to start mid-sentence)
 * @param opts     { mathLang: 'auto'|'he'|'en', blockLangs: string[] }
 */
export function buildParts(tokens, sent, fromTi, opts) {
  const parts = [];
  // tight: the voice changes inside one formula (W^{ext}): no added gap there.
  const add = (lang, raw, ti, inMath = false) => {
    const text = cleanSpeech(raw);
    if (!text) return;
    let p = parts[parts.length - 1];
    const glue = /^[.,;:!?)\]״"']/.test(text);
    if (!p || (p.lang !== lang && !(glue && !/[A-Za-z֐-׿0-9]/.test(text)))) {
      const prev = p;
      p = { lang, text: '', map: [] };
      if (inMath && prev && prev.map.length && prev.map[prev.map.length - 1].ti === ti) p.tight = true;
      parts.push(p);
    }
    if (p.text && !glue) p.text += ' ';
    const start = p.text.length;
    p.text += text;
    p.map.push({ start, end: p.text.length, ti });
  };
  for (let i = Math.max(fromTi, sent.start); i <= sent.end; i++) {
    const t = tokens[i];
    const blockLang = opts.blockLangs[t.block] || 'he';
    if (t.kind === 'word') {
      const last = parts[parts.length - 1];
      add(t.lang || (last ? last.lang : blockLang), t.text, i);
    } else {
      const ml = opts.mathLang === 'auto' ? blockLang : opts.mathLang;
      for (const seg of speakLatex(t.tex, ml)) add(seg.lang, seg.text, i, true);
    }
  }
  // Where the language (and so the voice) changes mid-sentence, end the part with a comma.
  // It is never shown on screen; it only makes the voice leave a natural gap between words.
  // Not inside a formula: "q in" should flow as one.
  for (let k = 0; k < parts.length - 1; k++) {
    if (!parts[k + 1].tight && !/[.,;:!?]$/.test(parts[k].text)) parts[k].text += ',';
  }
  return parts;
}

/** Which token is being spoken at character `ci` of a part. */
export function tokenAt(part, ci) {
  let best = part.map[0] ? part.map[0].ti : null;
  for (const m of part.map) {
    if (m.start <= ci) best = m.ti;
    else break;
  }
  return best;
}
