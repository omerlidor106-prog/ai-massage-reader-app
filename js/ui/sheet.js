// A panel that slides over the page (history, settings, paste). One at a time.

const $ = (id) => document.getElementById(id);
let onCloseCb = null;

export function openSheet(title, content, onClose) {
  const sheet = $('sheet');
  $('sheetTitle').textContent = title;
  const body = $('sheetBody');
  body.textContent = '';
  body.appendChild(content);
  onCloseCb = onClose || null;
  sheet.hidden = false;
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => sheet.classList.add('open'));
  $('sheetClose').focus();
}

export function closeSheet() {
  const sheet = $('sheet');
  if (sheet.hidden) return;
  sheet.classList.remove('open');
  document.body.classList.remove('sheet-open');
  setTimeout(() => { sheet.hidden = true; $('sheetBody').textContent = ''; }, 200);
  const cb = onCloseCb;
  onCloseCb = null;
  if (cb) cb();
}

export function isSheetOpen() { return !$('sheet').hidden; }

export function initSheet() {
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheetShade').addEventListener('click', closeSheet);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isSheetOpen() && !$('dlg').open) closeSheet(); });
}

/** Tiny element builder for panel contents. */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
}
