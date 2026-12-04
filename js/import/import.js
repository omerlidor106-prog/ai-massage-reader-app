// One entry point for every way text gets into the app (paste, paste button, share, history).
// Picks the richest version available: formatted HTML when it is complete, otherwise plain text.

import { htmlToDoc, docText } from './html-to-doc.js';
import { markdownToDoc } from './markdown-to-doc.js';

/**
 * @param {{html?: string, text?: string}} src
 * @returns {{doc, title: string, text: string} | null}
 */
export function importContent({ html = '', text = '' }) {
  let doc = null;
  if (html && html.trim()) {
    try {
      doc = htmlToDoc(html);
      const got = docText(doc).replace(/\s+/g, '').length;
      const want = text.replace(/\s+/g, '').length;
      // Some apps put a thin or broken HTML copy next to the text: then trust the text.
      if (!got || (want && got < want * 0.6)) doc = null;
    } catch (e) {
      doc = null;
    }
  }
  if (!doc && text && text.trim()) doc = markdownToDoc(text);
  if (!doc || !doc.blocks.length) return null;
  const plain = docText(doc);
  return { doc, title: makeTitle(doc, plain), text: plain };
}

function makeTitle(doc, plain) {
  const h = doc.blocks.find((b) => b.type === 'heading');
  const firstLine = (h ? h.inlines.map((x) => x.text || x.tex || '').join('') : plain.split('\n').find((l) => l.trim()) || '').trim();
  return firstLine.length > 70 ? firstLine.slice(0, 68).trim() + '…' : firstLine;
}

/** Text shared from another app may be only a link (Gemini's share button does that). */
export function isOnlyLink(text) {
  return /^\s*https?:\/\/\S+\s*$/.test(text || '');
}
