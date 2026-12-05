// Turns a LaTeX formula into words, in Hebrew or English.
// Returns speech segments: [{ lang: 'he' | 'en', text }], because a Hebrew reading
// can still contain an English label (and the other way round), each needing its own voice.

import { parseLatex } from './latex-parser.js';
import { WORDS, HE_LETTERS, EN_LETTERS, GREEK, FUNCS, SYMBOLS, UNITS, UNIT_PREFIX, LABELS } from './speech-words.js';

const cache = new Map();

export function speakLatex(tex, lang = 'he') {
  const key = lang + '\u0000' + tex;
  if (cache.has(key)) return cache.get(key);
  const out = new Out(lang);
  try {
    speakSeq(parseLatex(tex).items, out);
  } catch (e) {
    out.segs = [{ lang: 'en', text: String(tex).replace(/\\/g, ' ') }];
  }
  const segs = out.finish();
  if (cache.size > 2000) cache.clear();
  cache.set(key, segs);
  return segs;
}

/** Plain string version, used by tests and by accents that wrap a whole sub-formula. */
export function speakLatexText(tex, lang = 'he') {
  return speakLatex(tex, lang).map((s) => s.text).join(' ');
}

class Out {
  constructor(lang) { this.lang = lang; this.li = lang === 'he' ? 0 : 1; this.W = WORDS[lang]; this.segs = []; }
  w(text, lang = this.lang) {
    if (!text) return;
    const last = this.segs[this.segs.length - 1];
    if (last && last.lang === lang) last.text += ' ' + text;
    else this.segs.push({ lang, text: String(text) });
  }
  pause() {
    const last = this.segs[this.segs.length - 1];
    if (last && !/[,]\s*$/.test(last.text)) last.text += ',';
  }
  finish() {
    return this.segs
      .map((s) => ({ lang: s.lang, text: s.text.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/,+/g, ',').replace(/^[,\s]+|[,\s]+$/g, '') }))
      .filter((s) => s.text);
  }
}

const OPEN = { '(': ')', '[': ']', '{': '}', '⟨': '⟩' };
const CLOSERS = new Set([')', ']', '}', '⟩']);
const RELATION_SYMS = new Set(['neq', 'ne', 'le', 'leq', 'ge', 'geq', 'approx', 'equiv', 'to', 'rightarrow', 'Rightarrow', 'implies', 'sim', 'propto', 'lt', 'gt']);
const BINARY_SYMS = new Set(['times', 'cdot', 'div', 'pm', 'mp', ...RELATION_SYMS]);

function isAtom(n) {
  return n && ['num', 'var', 'text', 'sym', 'scripts', 'accent', 'func', 'prime'].includes(n.type) && !(n.type === 'sym' && BINARY_SYMS.has(n.name));
}

/** A formula is "simple" when it has no + - = and no nested fraction: it can be read without start/end words. */
function isSimple(node) {
  const items = node && (node.type === 'group' || node.type === 'seq') ? node.items : [node];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it) continue;
    if (['frac', 'bigop', 'env', 'sqrt'].includes(it.type)) return false;
    if (it.type === 'op' && /[-+=<>−±]/.test(it.v) && i > 0) return false;
    if (it.type === 'op' && OPEN[it.v]) {
      // "U(r)" is function notation and still reads simply; other brackets do not.
      const j = findClose(items, i);
      const prev = items[i - 1];
      const applied = prev && ['var', 'scripts', 'func'].includes(prev.type);
      if (j < 0 || !applied || hasTopLevelOperator(items.slice(i + 1, j))) return false;
      i = j;
      continue;
    }
    if (it.type === 'sym' && RELATION_SYMS.has(it.name)) return false;
    if (it.type === 'group' && !isSimple(it)) return false;
  }
  return true;
}

function findClose(items, i) {
  const open = items[i].v;
  const close = OPEN[open];
  let d = 0;
  for (let j = i; j < items.length; j++) {
    const it = items[j];
    if (it.type !== 'op') continue;
    if (it.v === open) d++;
    else if (it.v === close) { d--; if (d === 0) return j; }
  }
  return -1;
}

function hasTopLevelOperator(items) {
  return items.some((it, k) => (it.type === 'op' && /[-+=<>−±]/.test(it.v) && k > 0) || (it.type === 'sym' && BINARY_SYMS.has(it.name)));
}

function isUnaryPosition(items, i) {
  const prev = items[i - 1];
  if (!prev) return true;
  if (prev.type === 'op') return !CLOSERS.has(prev.v) && prev.v !== '|' && prev.v !== '!';
  if (prev.type === 'sym') return BINARY_SYMS.has(prev.name);
  return false;
}

function speakSeq(items, out) {
  for (let i = 0; i < items.length; i++) {
    const n = items[i];
    if (n.type === 'op') { i = speakOp(items, i, out); continue; }
    // "\mu\text{C}": the Greek mu written as a unit prefix.
    if (n.type === 'sym' && n.name === 'mu' && items[i + 1] && items[i + 1].type === 'text') {
      const unit = unitSpeech(items[i + 1].v, out.li);
      if (unit) { out.w(out.W.micro + ' ' + unit); i++; continue; }
    }
    speakNode(n, out);
  }
}

function speakOp(items, i, out) {
  const W = out.W;
  const v = items[i].v;
  if (v === '-' || v === '−') { out.w(isUnaryPosition(items, i) ? W.unaryMinus : W.minus); return i; }
  if (v === '+') { out.w(isUnaryPosition(items, i) ? W.unaryPlus : W.plus); return i; }
  if (OPEN[v]) {
    const j = findClose(items, i);
    if (j < 0) return i;
    const inner = items.slice(i + 1, j);
    const prev = items[i - 1];
    const applied = prev && (prev.type === 'var' || prev.type === 'func' || prev.type === 'scripts' || (prev.type === 'sym' && !BINARY_SYMS.has(prev.name)));
    if (inner.length === 0) return j;
    if (applied && !hasTopLevelOperator(inner)) {
      if (prev.type !== 'func') out.w(W.of);
      speakSeq(inner, out);
    } else if (inner.length === 1 || (inner.length === 2 && inner[0].type === 'op' && /[-+−]/.test(inner[0].v))) {
      speakSeq(inner, out);
    } else {
      out.w(W.openParen); out.pause();
      speakSeq(inner, out);
      out.pause(); out.w(W.closeParen); out.pause();
    }
    return j;
  }
  if (v === '|' || v === '‖') {
    let j = -1;
    for (let k = i + 1; k < items.length; k++) if (items[k].type === 'op' && items[k].v === v) { j = k; break; }
    if (j > i + 1) {
      out.w(v === '|' ? W.abs : W.norm);
      speakSeq(items.slice(i + 1, j), out);
      out.pause();
      return j;
    }
    return i;
  }
  if (v === ',' || v === ';' || v === ':' || v === '&' || v === '\\\\') { out.pause(); return i; }
  if (v === '.' || CLOSERS.has(v) || v === "'" || v === '"') return i;
  const key = SYMBOLS[v];
  if (key && W[key]) out.w(W[key]);
  return i;
}

function letter(v, out) {
  if (out.lang === 'he') { const h = HE_LETTERS[v.toLowerCase()]; if (h) { out.w(h); return; } }
  out.w(out.lang === 'en' ? (EN_LETTERS[v] || v) : v);
}

function speakText(raw, out) {
  const s = String(raw).trim();
  if (!s) return;
  const unit = unitSpeech(s, out.li);
  if (unit) { out.w(unit); return; }
  if (/^[A-Za-z]$/.test(s)) { letter(s, out); return; }
  if (/[֐-׿]/.test(s)) out.w(s, 'he');
  else if (/[A-Za-z]/.test(s)) out.w(s, 'en');
  else out.w(s);
}

function unitWord(p, li) {
  if (UNITS[p]) return UNITS[p][li];
  const pre = UNIT_PREFIX[p[0]];
  const base = UNITS[p.slice(1)];
  if (pre && base) return li === 0 ? `${pre[0]} ${base[0]}` : pre[1] + base[1];
  return null;
}

/** "J/C" → "ג׳אול חלקי קולון"; returns null when the text is not a unit. */
function unitSpeech(raw, li) {
  const s = String(raw).replace(/\s+/g, '');
  if (!s || s.length > 12) return null;
  const words = [];
  let perNext = false;
  for (const p of s.split(/([/·*])/)) {
    if (!p) continue;
    if (p === '/') { words.push(li === 0 ? 'חלקי' : 'per'); perNext = true; continue; }
    if (p === '·' || p === '*') continue;
    const m = /^(.+?)(\^?(\d))?$/.exec(p);
    let w = unitWord(m[1], li);
    if (!w) return null;
    if (li === 1 && perNext) w = w.replace(/s$/, '');
    perNext = false;
    words.push(w);
    if (m[3] === '2') words.push(WORDS[li === 0 ? 'he' : 'en'].squared);
    else if (m[3] === '3') words.push(WORDS[li === 0 ? 'he' : 'en'].cubed);
  }
  return words.length ? words.join(' ') : null;
}

function subText(node, out) {
  const o = new Out(out.lang);
  speakNode(node, o);
  return o.finish().map((s) => s.text).join(' ');
}

function isLabel(node) {
  if (!node) return false;
  if (node.type === 'text') return /[A-Za-z֐-׿]{2,}/.test(node.v);
  if (node.type === 'group') return node.items.length > 0 && node.items.every(isLabel);
  return false;
}

/** The letters of a short label (W^{ext}, F_{\\text{net}}), or null when the node is not one. */
function labelLetters(node) {
  if (node && node.type === 'group' && node.items.length === 1) node = node.items[0];
  if (!node) return null;
  if (node.type === 'text') return /^[A-Za-z]{2,}$/.test(node.v.trim()) ? { v: node.v.trim(), text: true } : null;
  if (node.type === 'group' && node.items.length > 1 && node.items.every((x) => x.type === 'var' && /^[A-Za-z]$/.test(x.v))) {
    return { v: node.items.map((x) => x.v).join(''), text: false };
  }
  return null;
}

/**
 * Says a short label written in English letters (W^{ext}, F_{\\text{net}}) as the English
 * word, in the formula's own voice. Returns false when the node should be read as usual
 * (x^{ab} is a power; a long \\text{...} word goes to the English voice).
 */
function speakLabel(node, out) {
  const l = labelLetters(node);
  if (!l) return false;
  const key = l.v.toLowerCase();
  const known = key in LABELS;
  if (!known && !(l.text && l.v.length <= 3)) return false;
  if (out.lang === 'en') { out.w(l.v); return true; }
  if (LABELS[key]) { out.w(LABELS[key]); return true; }
  for (const c of l.v) letter(c, out);
  return true;
}

function speakNode(n, out) {
  const W = out.W;
  switch (n.type) {
    case 'num': out.w(n.v); break;
    case 'var': letter(n.v, out); break;
    case 'text': speakText(n.v, out); break;
    case 'group': speakSeq(n.items, out); break;
    case 'prime': out.w(W.prime); break;
    case 'sym': {
      const g = GREEK[n.name] || GREEK[n.name.toLowerCase()];
      if (g) { out.w(g[out.li]); break; }
      const key = SYMBOLS[n.name];
      if (key && W[key]) { out.w(W[key]); break; }
      if (n.name.length > 1) out.w(n.name, 'en');
      break;
    }
    case 'func': { const f = FUNCS[n.name]; out.w(f ? f[out.li] : n.name, f ? out.lang : 'en'); break; }
    case 'bigop': out.w(bigopWord(n.name, W)); out.w(W.ofBig); break;
    case 'frac':
      if (isSimple(n.num) && isSimple(n.den)) {
        speakNode(n.num, out); out.w(W.over); speakNode(n.den, out);
      } else {
        out.w(W.fracStart); speakNode(n.num, out); out.pause();
        out.w(W.fracMid); speakNode(n.den, out); out.pause(); out.w(W.fracEnd); out.pause();
      }
      break;
    case 'binom': out.w(W.binom(subText(n.n, out), subText(n.k, out))); break;
    case 'sqrt': {
      const idx = n.idx ? subText(n.idx, out) : '';
      if (!idx || idx === '2') out.w(W.sqrt);
      else if (idx === '3') out.w(W.cbrt);
      else out.w(`${W.nthRootA} ${idx} ${W.nthRootB}`);
      speakNode(n.arg, out);
      if (!isSimple(n.arg)) { out.pause(); out.w(W.endRoot); out.pause(); }
      break;
    }
    case 'accent': {
      const x = subText(n.arg, out);
      const fn = { vec: W.vec, overrightarrow: W.vec, hat: W.hat, widehat: W.hat, bar: W.bar, overline: W.bar,
        dot: W.dot, ddot: W.ddot, tilde: W.tilde, widetilde: W.tilde }[n.acc];
      out.w(fn ? fn(x) : x);
      break;
    }
    case 'scripts': speakScripts(n, out); break;
    case 'env':
      for (const row of n.rows) { speakSeq(row, out); out.pause(); }
      break;
    case 'op': speakOp([n], 0, out); break;
    default: break;
  }
}

function bigopWord(name, W) {
  if (name === 'sum') return W.sum;
  if (name === 'prod') return W.prod;
  if (name === 'oint') return W.oint;
  if (name.startsWith('lim')) return W.lim;
  if (name.includes('int')) return W.int;
  return name;
}

function speakScripts(n, out) {
  const W = out.W;
  const base = n.base;
  if (base.type === 'bigop') {
    out.w(bigopWord(base.name, W));
    if (base.name.startsWith('lim')) {
      if (n.sub) { out.w(W.when); speakNode(n.sub, out); }
    } else {
      if (n.sub) { out.w(base.name.includes('int') ? W.fromInt : W.from); speakNode(n.sub, out); }
      if (n.sup) { out.w(W.upTo); speakNode(n.sup, out); }
    }
    out.pause(); out.w(W.ofBig);
    return;
  }
  speakNode(base, out);
  // A word label above (W^{ext}) is said right after the letter, before what is below it.
  const supSaid = !!n.sup && speakLabel(n.sup, out);
  if (n.sub && !speakLabel(n.sub, out)) speakNode(n.sub, out);
  if (!n.sup || supSaid) return;
  const sup = n.sup.type === 'group' && n.sup.items.length === 1 ? n.sup.items[0] : n.sup;
  if (sup.type === 'prime') out.w(W.prime);
  else if (sup.type === 'num' && sup.v === '2') out.w(W.squared);
  else if (sup.type === 'num' && sup.v === '3') out.w(W.cubed);
  else if (sup.type === 'op' && (sup.v === '*' || sup.v === '∗')) out.w(W.star);
  else if (sup.type === 'sym' && (sup.name === 'circ' || sup.name === 'degree')) out.w(W.degree);
  else if (isLabel(n.sup)) speakNode(n.sup, out);
  else {
    out.w(W.power);
    speakNode(n.sup, out);
    if (!isSimple(n.sup)) { out.pause(); out.w(W.endPower); out.pause(); }
  }
}
