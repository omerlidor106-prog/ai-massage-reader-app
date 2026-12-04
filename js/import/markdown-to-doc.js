// Converts plain text (usually Markdown, as Claude copies it) into the document model.
// Math is taken out first so the Markdown reader cannot damage it, then put back as
// placeholders that html-to-doc.js recognises.

import { marked } from '../../vendor/marked/marked.esm.js';
import { htmlToDoc } from './html-to-doc.js';

const BACKSLASH = '';

const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function markdownToDoc(text) {
  const maths = [];
  const hold = (tex, display) => { maths.push({ tex: tex.trim(), display }); return `MATHPH${maths.length - 1}X`; };
  let src = String(text).replace(/\r\n?/g, '\n');
  src = src.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (m, a, b) => hold(a ?? b, true));
  src = src.replace(/\\\(([\s\S]+?)\\\)|\$(?=\S)((?:\\.|[^$\\\n])+?)(?<=\S)\$(?!\d)/g, (m, a, b) => hold(a ?? b, false));
  // Raw formulas without markers (Gemini's plain text) still contain backslashes: shield them from Markdown escapes.
  src = src.replace(/\\/g, BACKSLASH);
  let html = marked.parse(src, { gfm: true, breaks: true, async: false });
  html = html.split(BACKSLASH).join('\\');
  html = html.replace(/MATHPH(\d+)X/g, (m, i) => {
    const x = maths[+i];
    return x ? `<span data-tex="${escAttr(x.tex)}" data-display="${x.display ? 1 : 0}"></span>` : '';
  });
  return htmlToDoc(html);
}
