// Finds math formulas inside a run of ordinary text.
//
// Two kinds of input reach this module:
//  1. Text with explicit markers ($...$, \(...\), $$...$$, \[...\]), as Claude writes it.
//  2. Text with raw formulas and no markers at all, as Gemini's copy button gives it,
//     e.g. "מסומנת באותיות W_{ab} ונמדדת ביחידות של ג׳אול (\text{J})".
// For (2) we split the text into Hebrew words, spaces and "other" tokens, and decide
// which runs of "other" tokens are math.
//
// Result: an array of parts: { t: 'text', text } | { t: 'math', tex, display? }

import { HEB_RE } from '../text/lang.js';

const DELIM_RE = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?=\S)((?:\\.|[^$\\\n])+?)(?<=\S)\$(?!\d)/g;

/** Main entry: explicit markers first, then the marker-free detector on what is left. */
export function splitInlineMath(text) {
  const out = [];
  for (const part of splitDelimited(text)) {
    if (part.t === 'math') out.push(part);
    else out.push(...detectRawMath(part.text));
  }
  return mergeText(out);
}

export function splitDelimited(text) {
  const out = [];
  let last = 0;
  DELIM_RE.lastIndex = 0;
  let m;
  while ((m = DELIM_RE.exec(text))) {
    if (m.index > last) out.push({ t: 'text', text: text.slice(last, m.index) });
    const display = m[1] !== undefined || m[2] !== undefined;
    const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
    out.push(display ? { t: 'math', tex, display: true } : { t: 'math', tex });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: 'text', text: text.slice(last) });
  return out;
}

// ---- marker-free detection -------------------------------------------------

// A token is "strong" math if it has a LaTeX command, a real sub/superscript, or a math operator.
const CMD_RE = /\\[A-Za-z]+/;
const SCRIPT_RE = /[A-Za-z0-9})][_^](?:\{|[A-Za-z0-9](?![A-Za-z]{2}))/;
const OPERATOR_RE = /[=<>≤≥≈≠±×÷·√∑∫]/;
const URL_RE = /:\/\/|^www\./i;
const LETTER_VAR_RE = /^[A-Za-z](?:'|′|\d)*$/;
const NUMBER_RE = /^[-+−]?\d+(?:[.,]\d+)*%?$/;
const OPS_ONLY_RE = /^[-+−*/=<>()[\]|,.:;]+$/;
const ARITH_RE = /[-+−*/=<>]/;

function classify(s) {
  if (URL_RE.test(s)) return 'word';
  if (CMD_RE.test(s) || SCRIPT_RE.test(s) || OPERATOR_RE.test(s)) return 'strong';
  const core = s.replace(/^[(\["'״׳]+/, '').replace(/[)\].,;:!?"'״׳]+$/, '');
  if (!core || OPS_ONLY_RE.test(s)) return 'op';
  if (LETTER_VAR_RE.test(core)) return 'var';
  if (NUMBER_RE.test(core)) return 'num';
  if (OPS_ONLY_RE.test(core)) return 'op';
  return 'word';
}

/** Split text into Hebrew runs, whitespace runs and "other" tokens (brace-aware). */
function scan(text) {
  const toks = [];
  const n = text.length;
  let i = 0;
  while (i < n) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      let j = i;
      while (j < n && /\s/.test(text[j])) j++;
      toks.push({ k: 'ws', s: text.slice(i, j) });
      i = j;
      continue;
    }
    if (HEB_RE.test(ch)) {
      let j = i;
      while (j < n && HEB_RE.test(text[j])) j++;
      toks.push({ k: 'heb', s: text.slice(i, j) });
      i = j;
      continue;
    }
    let j = i;
    let depth = 0;
    while (j < n) {
      const c = text[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '{') depth++;
      else if (c === '}') depth = Math.max(0, depth - 1);
      else if (depth === 0 && (/\s/.test(c) || HEB_RE.test(c))) break;
      j++;
    }
    j = Math.min(j, n);
    let s = text.slice(i, j);
    // "ו-q_2", "ב-6\text{ J}": a hyphen glued to a Hebrew prefix belongs to the Hebrew word.
    const prev = toks[toks.length - 1];
    if (prev && prev.k === 'heb' && /^[-–]/.test(s)) {
      prev.s += s[0];
      s = s.slice(1);
    }
    if (s) toks.push({ k: 'oth', s, cls: classify(s) });
    i = j;
  }
  return toks;
}

function neighbourIsHebrewOrEdge(toks, from, step) {
  for (let i = from; i >= 0 && i < toks.length; i += step) {
    if (toks[i].k === 'ws') continue;
    return toks[i].k === 'heb';
  }
  return true;
}

export function detectRawMath(text) {
  const toks = scan(text);
  const out = [];
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    if (t.k !== 'oth' || t.cls === 'word') {
      out.push({ t: 'text', text: t.s });
      i++;
      continue;
    }
    // Extend over a run of non-word "other" tokens and the spaces between them.
    let last = i;
    for (let j = i; j < toks.length; j++) {
      const x = toks[j];
      if (x.k === 'ws') continue;
      if (x.k === 'oth' && x.cls !== 'word') { last = j; continue; }
      break;
    }
    const span = toks.slice(i, last + 1);
    const oths = span.filter((x) => x.k === 'oth');
    const strong = oths.some((x) => x.cls === 'strong');
    const vars = oths.filter((x) => x.cls === 'var').length;
    const hebCtx = neighbourIsHebrewOrEdge(toks, i - 1, -1) && neighbourIsHebrewOrEdge(toks, last + 1, 1);
    const arith = oths.some((x) => x.cls === 'op' && ARITH_RE.test(x.s));
    const isMath = strong || (vars > 0 && hebCtx && (oths.length === 1 || arith));
    const raw = span.map((x) => x.s).join('');
    if (isMath) out.push(...trimMath(raw));
    else out.push({ t: 'text', text: raw });
    i = last + 1;
  }
  return mergeText(out);
}

const count = (s, ch) => s.split(ch).length - 1;

function matchingClose(s, openIdx) {
  let d = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '(') d++;
    else if (s[i] === ')') { d--; if (d === 0) return i; }
  }
  return -1;
}

/** Move punctuation and unbalanced brackets at the edges of a math run back into the text. */
function trimMath(raw) {
  let s = raw;
  let pre = '';
  let post = '';
  const takeEnd = () => { const m = /\s*$/.exec(s); post = m[0] + post; s = s.slice(0, s.length - m[0].length); };
  const takeStart = () => { const m = /^\s*/.exec(s); pre += m[0]; s = s.slice(m[0].length); };
  for (let guard = 0; guard < 50 && s; guard++) {
    const first = s[0];
    const last = s[s.length - 1];
    const escaped = s.length > 1 && s[s.length - 2] === '\\';
    if (!escaped && /[.,;:!?"'״׳]/.test(last)) { post = last + post; s = s.slice(0, -1); takeEnd(); continue; }
    if (/["'״׳]/.test(first)) { pre += first; s = s.slice(1); takeStart(); continue; }
    if (!escaped && (last === '(' || last === '[')) { post = last + post; s = s.slice(0, -1); takeEnd(); continue; }
    if (first === ')' || first === ']') { pre += first; s = s.slice(1); takeStart(); continue; }
    if (!escaped && last === ')' && count(s, '(') < count(s, ')')) { post = last + post; s = s.slice(0, -1); takeEnd(); continue; }
    if (first === '(' && count(s, '(') > count(s, ')')) { pre += first; s = s.slice(1); takeStart(); continue; }
    if (!escaped && last === ']' && count(s, '[') < count(s, ']')) { post = last + post; s = s.slice(0, -1); takeEnd(); continue; }
    if (first === '[' && count(s, '[') > count(s, ']')) { pre += first; s = s.slice(1); takeStart(); continue; }
    if (first === '(' && last === ')' && matchingClose(s, 0) === s.length - 1) {
      pre += '('; post = ')' + post; s = s.slice(1, -1); takeStart(); takeEnd(); continue;
    }
    break;
  }
  const out = [];
  if (pre) out.push({ t: 'text', text: pre });
  if (s) {
    const c = classify(s.replace(/\s+/g, ''));
    if (c === 'num' || c === 'op') out.push({ t: 'text', text: s });
    else out.push({ t: 'math', tex: s });
  }
  if (post) out.push({ t: 'text', text: post });
  return out;
}

function mergeText(parts) {
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (p.t === 'text' && prev && prev.t === 'text') prev.text += p.text;
    else if (p.t !== 'text' || p.text) out.push({ ...p });
  }
  return out;
}
