// Text size of the message: the settings slider, two-finger pinch on a touch screen,
// and Ctrl + mouse wheel (or a touchpad pinch) on a computer. While the size changes,
// the text under the fingers / mouse stays in place on the screen.
// The browser's own page zoom is turned off for touch (css: touch-action), since this replaces it.

import { settings } from '../store/settings.js';

export const MIN_SIZE = 14;
export const MAX_SIZE = 36;
const WHEEL_STEP = 60; // wheel distance for one size step

const clamp = (n) => Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, n)));

export function applyFontSize() {
  document.documentElement.style.setProperty('--fs', settings.get('fontSize') + 'px');
}

/** Change the size, keeping the text at screen height y where it was. */
function resizeAt(size, y) {
  size = clamp(size);
  if (size === settings.get('fontSize')) return;
  const doc = document.getElementById('doc');
  const anchor = doc && !doc.hidden ? nearest(doc, y) : null;
  const before = anchor ? anchor.getBoundingClientRect().top : 0;
  settings.set('fontSize', size); // applyFontSize runs through the settings listener
  if (anchor) scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
}

/** The word or formula closest to height y in the message. */
function nearest(doc, y) {
  const x = innerWidth / 2;
  for (let dy = 0; dy < 80; dy += 8) {
    for (const yy of [y + dy, y - dy]) {
      const el = document.elementFromPoint(x, yy);
      const w = el && el.closest && el.closest('[data-t]');
      if (w && doc.contains(w)) return w;
    }
  }
  return doc.querySelector('[data-t]');
}

export function initTextSize() {
  applyFontSize();

  // Ctrl + wheel, and touchpad pinch (which browsers report as Ctrl + wheel).
  let acc = 0;
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    acc += e.deltaY;
    const steps = Math.trunc(acc / WHEEL_STEP);
    if (!steps) return;
    acc -= steps * WHEEL_STEP;
    resizeAt(settings.get('fontSize') - steps, e.clientY);
  }, { passive: false });

  // Two-finger pinch.
  let start = null;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const midY = (t) => (t[0].clientY + t[1].clientY) / 2;
  addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) start = { d: dist(e.touches), size: settings.get('fontSize') };
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!start || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    resizeAt(start.size * (dist(e.touches) / start.d), midY(e.touches));
  }, { passive: false });
  addEventListener('touchend', (e) => { if (e.touches.length < 2) start = null; }, { passive: true });
}
