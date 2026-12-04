// Converts the formatted (HTML) version of a copied chat message into the app's own
// simple document model. Only text, basic formatting and math are kept, so nothing from
// the pasted HTML (scripts, styles, links) ever runs or shows up in the page.
//
// Document model:
//   { blocks: [
//       { type: 'heading', level, inlines }   { type: 'para', inlines, quote? }
//       { type: 'li', depth, ordered, num, cont?, inlines }   { type: 'math', tex }
//       { type: 'code', text }   { type: 'table', rows: [[{ head, inlines }]] }   { type: 'hr' } ] }
//   inline: { t: 'text', text, b?, i?, code? } | { t: 'math', tex } | { t: 'br' }

import { splitInlineMath } from './inline-math.js';

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BUTTON', 'IMG', 'INPUT', 'SELECT', 'TEXTAREA',
  'IFRAME', 'OBJECT', 'EMBED', 'VIDEO', 'AUDIO', 'CANVAS', 'MAT-ICON', 'HEAD', 'META', 'LINK', 'TITLE']);
const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'ASIDE', 'NAV', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE', 'TABLE', 'HR', 'FIGURE', 'DL', 'DT', 'DD', 'BODY']);
const BLOCK_SELECTOR = 'p,div,ul,ol,li,h1,h2,h3,h4,h5,h6,pre,table,blockquote,hr,section,article,.katex-display';

export function htmlToDoc(html) {
  const dom = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [];
  walk(dom.body, blocks, { quote: false });
  return { blocks: blocks.filter(keepBlock) };
}

/** Plain text of a document, for titles, search and checks. */
export function docText(doc) {
  const parts = [];
  for (const b of doc.blocks) {
    if (b.inlines) parts.push(inlineText(b.inlines));
    else if (b.type === 'math') parts.push(b.tex);
    else if (b.type === 'code') parts.push(b.text);
    else if (b.type === 'table') for (const r of b.rows) for (const c of r) parts.push(inlineText(c.inlines));
  }
  return parts.join('\n');
}

export function inlineText(inlines) {
  return inlines.map((x) => (x.t === 'text' ? x.text : x.t === 'math' ? x.tex : '\n')).join('');
}

function keepBlock(b) {
  if (b.inlines) return b.inlines.length > 0;
  if (b.type === 'math') return !!b.tex;
  if (b.type === 'code') return !!b.text.trim();
  if (b.type === 'table') return b.rows.length > 0;
  return true;
}

function skip(el) {
  return SKIP.has(el.tagName) || el.localName === 'svg' || el.getAttribute('aria-hidden') === 'true' || el.hidden;
}

function annotation(el) {
  const a = el.querySelector('annotation[encoding*="tex" i]');
  return (a ? a.textContent : el.textContent).trim();
}

/** Recognises math in all the forms chat apps use when copying. */
function mathOf(el) {
  if (el.hasAttribute('data-tex')) return { tex: el.getAttribute('data-tex'), display: el.getAttribute('data-display') === '1' };
  const cl = el.classList;
  if (cl.contains('katex-display')) return { tex: annotation(el), display: true };
  if (cl.contains('katex')) return { tex: annotation(el), display: false };
  if (el.localName === 'math') return { tex: annotation(el), display: el.getAttribute('display') === 'block' };
  if (el.localName === 'mjx-container') {
    const t = el.getAttribute('data-latex') || el.getAttribute('aria-label') || el.textContent;
    return { tex: t.trim(), display: el.getAttribute('display') === 'true' };
  }
  if (el.hasAttribute('data-math')) return { tex: el.getAttribute('data-math'), display: el.tagName === 'DIV' };
  return null;
}

const CODE_HINT_RE = /;\s*$|\bfunction\b|=>|console\.|\bimport\b|\bdef\b|\breturn\b|<\/?[a-z]+>|\bvar\b|\bconst\b|\blet\b/m;
function looksLikeMath(t) {
  const s = t.trim();
  if (!s || s.length > 2000 || CODE_HINT_RE.test(s)) return false;
  return /\\[A-Za-z]+|[_^]\{|[_^][A-Za-z0-9]/.test(s) || (/^[A-Za-z0-9\s=+\-*/().,]+$/.test(s) && /=/.test(s) && s.length < 80);
}

function isContainer(el) {
  return BLOCK.has(el.tagName) || !!el.querySelector(BLOCK_SELECTOR);
}

function textInlines(raw, fmt) {
  const text = raw.replace(/[\s ]+/g, ' ');
  if (!text) return [];
  if (fmt.code) return [{ t: 'text', text, ...fmt }];
  return splitInlineMath(text).map((p) => {
    if (p.t === 'math') return p.display ? { t: 'mathblock', tex: p.tex } : { t: 'math', tex: p.tex };
    return { t: 'text', text: p.text, ...fmt };
  });
}

function inlinesOf(node, fmt, out = []) {
  for (const ch of node.childNodes) {
    if (ch.nodeType === 3) { out.push(...textInlines(ch.nodeValue, fmt)); continue; }
    if (ch.nodeType !== 1 || skip(ch)) continue;
    const m = mathOf(ch);
    if (m) { if (m.tex) out.push(m.display ? { t: 'mathblock', tex: m.tex } : { t: 'math', tex: m.tex }); continue; }
    const tag = ch.tagName;
    if (tag === 'BR') { out.push({ t: 'br' }); continue; }
    if (tag === 'UL' || tag === 'OL') continue;
    if (tag === 'STRONG' || tag === 'B') { inlinesOf(ch, { ...fmt, b: true }, out); continue; }
    if (tag === 'EM' || tag === 'I') { inlinesOf(ch, { ...fmt, i: true }, out); continue; }
    if (tag === 'CODE') {
      const t = ch.textContent;
      if (looksLikeMath(t)) out.push({ t: 'math', tex: t.trim() });
      else out.push({ t: 'text', text: t, ...fmt, code: true });
      continue;
    }
    if (tag === 'P' || tag === 'DIV') { inlinesOf(ch, fmt, out); out.push({ t: 'text', text: ' ', ...fmt }); continue; }
    inlinesOf(ch, fmt, out);
  }
  return out;
}

/** Tidy an inline list: merge neighbours, drop edge spaces and stray breaks. */
function tidy(list) {
  const out = [];
  for (const x of list) {
    const prev = out[out.length - 1];
    if (x.t === 'text' && prev && prev.t === 'text' && !!prev.b === !!x.b && !!prev.i === !!x.i && !!prev.code === !!x.code) {
      prev.text += x.text;
    } else out.push({ ...x });
  }
  for (const x of out) if (x.t === 'text' && !x.code) x.text = x.text.replace(/ {2,}/g, ' ');
  while (out.length && ((out[0].t === 'text' && !out[0].text.trim()) || out[0].t === 'br')) out.shift();
  while (out.length && ((out[out.length - 1].t === 'text' && !out[out.length - 1].text.trim()) || out[out.length - 1].t === 'br')) out.pop();
  if (out.length && out[0].t === 'text') out[0].text = out[0].text.replace(/^\s+/, '');
  const l = out[out.length - 1];
  if (l && l.t === 'text') l.text = l.text.replace(/\s+$/, '');
  return out;
}

/** Push inline content as one or more blocks, cutting it wherever a display formula sits inside. */
function pushInlineBlock(blocks, items, proto, contProto) {
  let buf = [];
  let first = true;
  const flush = () => {
    const inl = tidy(buf);
    buf = [];
    if (!inl.length) return;
    blocks.push({ ...(first ? proto : contProto || proto), inlines: inl });
    first = false;
  };
  for (const it of items) {
    if (it.t === 'mathblock') { flush(); blocks.push({ type: 'math', tex: it.tex }); first = false; } else buf.push(it);
  }
  flush();
}

function walk(container, blocks, ctx) {
  let buf = [];
  const para = () => ({ type: 'para', ...(ctx.quote ? { quote: true } : {}) });
  const flush = () => { pushInlineBlock(blocks, buf, para()); buf = []; };
  for (const node of container.childNodes) {
    if (node.nodeType === 3) { buf.push(...textInlines(node.nodeValue, {})); continue; }
    if (node.nodeType !== 1 || skip(node)) continue;
    const el = node;
    const tag = el.tagName;
    const m = mathOf(el);
    if (m) {
      if (!m.tex) continue;
      if (m.display) { flush(); blocks.push({ type: 'math', tex: m.tex }); } else buf.push({ t: 'math', tex: m.tex });
      continue;
    }
    if (/^H[1-6]$/.test(tag)) { flush(); pushInlineBlock(blocks, inlinesOf(el, {}), { type: 'heading', level: +tag[1] }); continue; }
    if (tag === 'P') { flush(); pushInlineBlock(blocks, inlinesOf(el, {}), para()); continue; }
    if (tag === 'UL' || tag === 'OL') { flush(); list(el, blocks, 0); continue; }
    if (tag === 'PRE') { flush(); blocks.push({ type: 'code', text: el.textContent.replace(/\n+$/, '') }); continue; }
    if (tag === 'CODE' && isStandalone(el)) {
      flush();
      const t = el.textContent;
      blocks.push(looksLikeMath(t) ? { type: 'math', tex: t.trim() } : { type: 'code', text: t });
      continue;
    }
    if (tag === 'BLOCKQUOTE') { flush(); walk(el, blocks, { ...ctx, quote: true }); continue; }
    if (tag === 'TABLE') { flush(); table(el, blocks); continue; }
    if (tag === 'HR') { flush(); blocks.push({ type: 'hr' }); continue; }
    if (tag === 'BR') { buf.push({ t: 'br' }); continue; }
    if (isContainer(el)) { flush(); walk(el, blocks, ctx); continue; }
    inlinesOf({ childNodes: [el] }, {}, buf);
  }
  flush();
}

/** A <code> that sits on its own line (no text right before or after it) is a block. */
function isStandalone(el) {
  const near = (n) => n && n.nodeType === 3 && n.nodeValue.trim();
  return !near(el.previousSibling) && !near(el.nextSibling);
}

function list(el, blocks, depth) {
  const ordered = el.tagName === 'OL';
  let num = Number(el.getAttribute('start')) || 1;
  for (const li of el.children) {
    if (li.tagName === 'UL' || li.tagName === 'OL') { list(li, blocks, depth + 1); continue; }
    if (li.tagName !== 'LI') continue;
    pushInlineBlock(blocks, inlinesOf(li, {}), { type: 'li', depth, ordered, num }, { type: 'li', depth, ordered, num, cont: true });
    for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') list(sub, blocks, depth + 1);
    num++;
  }
}

function table(el, blocks) {
  const rows = [];
  for (const tr of el.querySelectorAll('tr')) {
    const cells = [];
    for (const td of tr.children) {
      if (td.tagName !== 'TD' && td.tagName !== 'TH') continue;
      const inl = inlinesOf(td, {}).map((x) => (x.t === 'mathblock' ? { t: 'math', tex: x.tex } : x));
      cells.push({ head: td.tagName === 'TH', inlines: tidy(inl) });
    }
    if (cells.length) rows.push(cells);
  }
  blocks.push({ type: 'table', rows });
}
