// Where am I, where is the reading: the two marks on the progress bars, and the
// "back to the reading" button.
//
// - Blue stretch: the part of the message on the screen right now.
// - Yellow mark: the place being read (on the big bar it is the slider's knob).
// Normally the yellow mark sits inside the blue stretch. When the person has scrolled
// elsewhere, a button shows the way back (with an arrow up or down); it moves the
// screen only, the reading goes on as it was.

import { settings } from '../store/settings.js';

const $ = (id) => document.getElementById(id);

export function initWhere({ follower, progress, getTokens, topOffset, bottomOffset }) {
  const box = $('controls');
  const btn = $('backToReading');

  /** The first and last message pieces on the screen. */
  function onScreen() {
    const tokens = getTokens();
    if (!tokens.length || !tokens[0].el.isConnected) return null;
    const top = topOffset();
    const bottom = innerHeight - bottomOffset();
    const rect = (i) => tokens[i].el.getBoundingClientRect();
    let lo = 0;
    let hi = tokens.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (rect(m).bottom <= top) lo = m + 1; else hi = m; }
    const first = lo;
    hi = tokens.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (rect(m).top < bottom) lo = m; else hi = m - 1; }
    return [first, Math.max(first, lo)];
  }

  let queued = false;
  function drawView() {
    queued = false;
    const range = onScreen();
    if (!range) return;
    box.style.setProperty('--v0', progress.fracOf(range[0]).toFixed(4));
    box.style.setProperty('--v1', progress.fracOf(range[1] + 1).toFixed(4));
  }

  function update(where) {
    // While following, a brief moment off screen fixes itself: no button then.
    const show = !!where && (!follower.following || !settings.get('autoScroll'));
    btn.hidden = !show;
    btn.classList.toggle('up', where === 'up');
    if (!queued) { queued = true; requestAnimationFrame(drawView); }
  }

  follower.onChange = update;
  btn.addEventListener('click', () => follower.resume());
  return { refresh: () => update(follower.where()) };
}
