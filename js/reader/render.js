// Draws a document on screen and records every word and formula as a "token".
// Tokens are what the speech engine reads, highlights and jumps to.
//
// token: { el, kind: 'word' | 'math', text?, tex?, display?, lang, block, cell?, code? }

import { wordLang, dominantLang } from '../text/lang.js';
import { inlineText } from '../import/html-to-doc.js';

const h = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

export function renderDoc(doc, container) {
  container.textContent = '';
  const tokens = [];
  const blockLangs = [];
  // A standalone formula has no words of its own: it takes the language of the text before it
  // (or of the whole message when it comes first).
  const allText = doc.blocks.map((b) => (b.inlines ? textOnly(b.inlines) : '')).join(' ');
  let around = dominantLang(allText);
  doc.blocks.forEach((b, bi) => {
    const lang = b.inlines ? dominantLang(textOnly(b.inlines)) : b.type === 'table' ? tableLang(b) : around;
    if (b.inlines && /[A-Za-z\u0590-\u05FF]/.test(textOnly(b.inlines))) around = lang;
    blockLangs[bi] = lang;
    const el = renderBlock(b, bi, tokens, lang);
    if (el) container.appendChild(el);
  });
  glueMath(container);
  return { tokens, blockLangs };
}

/** Keep brackets and punctuation touching a formula on the same line as the formula. */
function glueMath(container) {
  const isWord = (n) => n && n.nodeType === 1 && n.classList.contains('w') && /^[^\s]*[(\[\])\].,;:!?״"'׳־-]+[^\s]*$|^[(\[]$/.test(n.textContent);
  for (const m of container.querySelectorAll('.m:not(.d)')) {
    const prev = m.previousSibling;
    const next = m.nextSibling;
    const gluePrev = isWord(prev) && /[(\[־-]$/.test(prev.textContent);
    const glueNext = isWord(next) && /^[)\].,;:!?״"'׳]/.test(next.textContent);
    if (!gluePrev && !glueNext) continue;
    const nb = h('span', 'nb');
    m.before(nb);
    if (gluePrev) nb.appendChild(prev);
    nb.appendChild(m);
    if (glueNext) nb.appendChild(next);
  }
}

function textOnly(inlines) {
  return inlines.filter((x) => x.t === 'text').map((x) => x.text).join(' ');
}

function tableLang(b) {
  return dominantLang(b.rows.flat().map((c) => textOnly(c.inlines)).join(' '));
}

function renderBlock(b, bi, tokens, lang) {
  const dir = lang === 'he' ? 'rtl' : 'ltr';
  switch (b.type) {
    case 'heading': {
      const e = h('h' + Math.min(6, Math.max(2, b.level + 1)), 'hd');
      e.dir = dir;
      renderInlines(b.inlines, e, bi, tokens);
      return e;
    }
    case 'para': {
      const e = h(b.quote ? 'blockquote' : 'p');
      e.dir = dir;
      renderInlines(b.inlines, e, bi, tokens);
      return e;
    }
    case 'li': {
      const e = h('div', 'li' + (b.cont ? ' cont' : ''));
      e.dir = dir;
      e.style.setProperty('--depth', b.depth);
      const mark = h('span', 'mark');
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = b.cont ? '' : b.ordered ? b.num + '.' : b.depth % 2 ? '◦' : '•';
      const body = h('div', 'li-body');
      renderInlines(b.inlines, body, bi, tokens);
      e.append(mark, body);
      return e;
    }
    case 'math': {
      const e = h('div', 'mb');
      e.dir = 'ltr';
      const span = h('span', 'm d');
      drawMath(span, b.tex, true);
      addToken(span, { kind: 'math', tex: b.tex, display: true, lang: null, block: bi }, tokens);
      e.appendChild(span);
      return e;
    }
    case 'code': {
      const e = h('pre', 'code');
      e.dir = 'ltr';
      e.textContent = b.text;
      return e;
    }
    case 'table': {
      const wrap = h('div', 'tbl');
      const t = h('table');
      t.dir = dir;
      b.rows.forEach((row, ri) => {
        const tr = h('tr');
        row.forEach((cell, ci) => {
          const td = h(cell.head ? 'th' : 'td');
          renderInlines(cell.inlines, td, bi, tokens, `${ri}:${ci}`);
          tr.appendChild(td);
        });
        t.appendChild(tr);
      });
      wrap.appendChild(t);
      return wrap;
    }
    case 'hr': return h('hr');
    default: return null;
  }
}

function addToken(el, tok, tokens) {
  el.dataset.t = tokens.length;
  tokens.push({ el, ...tok });
}

function renderInlines(inlines, parent, bi, tokens, cell) {
  for (const it of inlines) {
    if (it.t === 'br') { parent.appendChild(h('br')); continue; }
    if (it.t === 'math') {
      const span = h('span', 'm');
      span.dir = 'ltr';
      drawMath(span, it.tex, false);
      addToken(span, { kind: 'math', tex: it.tex, lang: null, block: bi, cell }, tokens);
      parent.appendChild(span);
      continue;
    }
    let wrap = parent;
    if (it.code) { wrap = h('code'); parent.appendChild(wrap); }
    else if (it.b || it.i) {
      wrap = h(it.b ? 'strong' : 'em');
      if (it.b && it.i) { const em = h('em'); wrap.appendChild(em); parent.appendChild(wrap); wrap = em; } else parent.appendChild(wrap);
    }
    for (const piece of it.text.split(/(\s+)/)) {
      if (!piece) continue;
      if (/^\s+$/.test(piece)) { wrap.appendChild(document.createTextNode(' ')); continue; }
      const w = h('span', 'w');
      w.textContent = piece;
      addToken(w, { kind: 'word', text: piece, lang: wordLang(piece), block: bi, cell, code: !!it.code }, tokens);
      wrap.appendChild(w);
    }
  }
}

function drawMath(span, tex, display) {
  const k = globalThis.katex;
  if (k) {
    try {
      k.render(tex, span, { displayMode: display, throwOnError: false, strict: 'ignore', output: 'html', trust: false });
      return;
    } catch (e) { /* fall through to plain text */ }
  }
  span.classList.add('raw');
  span.textContent = tex;
}

export { inlineText };
