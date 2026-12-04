// The progress bar under the playback buttons: how far into the message the reading is,
// and about how long is left at the current speed. Dragging it jumps to that place.
//
// "Time left" starts from a typical speaking pace and adjusts itself to the real voice
// on this device as it listens to how fast the reading actually moves.

import { t } from '../i18n/i18n.js';

const $ = (id) => document.getElementById(id);
const DEFAULT_CPS = 14; // characters per second at speed 1.0, a typical pace
const MATH_FACTOR = 1.3; // a formula takes longer to say than its LaTeX length suggests

export function initProgress({ player, onSeek }) {
  const bar = $('prog');
  const pct = $('progPct');
  const left = $('progLeft');
  let cum = [0];
  let total = 1;
  let dragging = false;
  let cps = DEFAULT_CPS;
  let lastT = 0;
  let lastC = 0;

  const tokenAtValue = (v) => tokenAtChars((v / 1000) * total);
  const tokenAtChars = (c) => {
    let lo = 0;
    let hi = cum.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= c) lo = mid; else hi = mid - 1; }
    return Math.max(0, lo);
  };

  const timeLeft = (chars) => {
    const sec = chars / (cps * player.rate);
    if (sec < 50) return t('lessThanMinute');
    const min = Math.round(sec / 60);
    return min === 1 ? t('oneMinuteLeft') : t('minutesLeft', min);
  };

  let shown = 0;
  const show = (c) => {
    shown = c;
    // The thin line on the edge of the screen when the buttons are tucked away.
    document.getElementById('controls').style.setProperty('--p', (c / total).toFixed(4));
    bar.value = Math.round((c / total) * 1000);
    pct.textContent = Math.round((c / total) * 100) + '%';
    left.textContent = c >= total - 1 ? '' : timeLeft(total - c);
  };

  function update(ti) {
    const c = cum[ti] || 0;
    const now = performance.now();
    // Learn the real pace from steady reading (ignore jumps and pauses).
    if (player.playing && lastT && now - lastT < 3000 && c > lastC && c - lastC < 200) {
      const inst = (c - lastC) / ((now - lastT) / 1000) / player.rate;
      if (inst > 5 && inst < 40) cps = cps * 0.95 + inst * 0.05;
    }
    lastT = now;
    lastC = c;
    if (!dragging) show(c);
  }

  function load(tokens) {
    cum = [];
    let c = 0;
    for (const t of tokens) {
      cum.push(c);
      c += (t.kind === 'word' ? t.text.length : Math.min(80, t.tex.length * MATH_FACTOR)) + 1;
    }
    total = c || 1;
    cum.push(total);
    lastT = 0;
    show(0);
  }

  bar.addEventListener('input', () => {
    dragging = true;
    const c = cum[tokenAtValue(+bar.value)] || 0;
    pct.textContent = Math.round((c / total) * 100) + '%';
    left.textContent = timeLeft(total - c);
  });
  bar.addEventListener('change', () => {
    dragging = false;
    lastT = 0;
    onSeek(tokenAtValue(+bar.value));
  });

  return {
    load,
    update,
    refresh: () => update(player.pos),
    done: () => show(total),
    relabel: () => { if (!dragging) show(shown); },
    /** Length and position in seconds at normal speed (for the device's media controls). */
    timing: (ti) => ({ duration: total / cps, position: (cum[ti] || 0) / cps }),
    tokenAtTime: (sec) => tokenAtChars(sec * cps),
  };
}
