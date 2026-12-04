// Every way a message can arrive: the paste button, a long-press paste, Ctrl+V,
// or Android's "Share" menu. Each hands back { html, text }.

import { isNative, call } from '../android/bridge.js';

/** Paste button: read the clipboard directly (asks permission on some devices). */
export async function readClipboard() {
  if (isNative) {
    let c = null;
    try { c = JSON.parse(call('clipboard') || 'null'); } catch (e) { /* nothing usable */ }
    return c && (c.html || c.text) ? { html: c.html || '', text: c.text || '' } : null;
  }
  const cb = navigator.clipboard;
  if (cb && cb.read) {
    try {
      const items = await cb.read();
      let html = '';
      let text = '';
      for (const it of items) {
        if (!html && it.types.includes('text/html')) html = await (await it.getType('text/html')).text();
        if (!text && it.types.includes('text/plain')) text = await (await it.getType('text/plain')).text();
      }
      if (html || text) return { html, text };
    } catch (e) { /* denied or unsupported: fall through */ }
  }
  if (cb && cb.readText) {
    try {
      const text = await cb.readText();
      if (text) return { html: '', text };
    } catch (e) { /* denied */ }
  }
  return null;
}

function fromEvent(e) {
  const dt = e.clipboardData;
  if (!dt) return null;
  const html = dt.getData('text/html') || '';
  const text = dt.getData('text/plain') || '';
  return html || text ? { html, text } : null;
}

/** A box you can long-press and choose "Paste" in (works everywhere, no permission needed). */
export function attachPasteZone(zone, onContent) {
  zone.addEventListener('paste', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const c = fromEvent(e);
    if (c) onContent(c);
  });
  // Keyboard clipboard suggestions insert text without a paste event.
  zone.addEventListener('input', () => {
    const text = zone.innerText || '';
    const html = zone.innerHTML;
    zone.innerHTML = '';
    if (text.trim()) onContent({ html, text });
  });
}

/** Ctrl+V anywhere on the page (computer). */
export function attachGlobalPaste(onContent) {
  document.addEventListener('paste', (e) => {
    const t = e.target;
    if (t && t.closest && (t.closest('input, textarea, select') || t.isContentEditable)) return;
    const c = fromEvent(e);
    if (c) { e.preventDefault(); onContent(c); }
  });
}

/** Text that arrived from Android's Share menu (see share_target in the manifest). */
export function takeSharedText() {
  const p = new URLSearchParams(location.search);
  if (!p.has('text') && !p.has('url') && !p.has('title')) return null;
  const text = [p.get('text'), p.get('url')].filter(Boolean).join('\n').trim();
  history.replaceState(null, '', location.pathname);
  return text ? { html: '', text } : null;
}
