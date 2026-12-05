// The playback bar at the bottom: play/pause, previous/next sentence, and speed (− / +).
// Speed changes take effect immediately, from the word being read.

import { settings } from '../store/settings.js';
import { t } from '../i18n/i18n.js';

const $ = (id) => document.getElementById(id);
export const MIN_RATE = 0.5;
export const MAX_RATE = 3;

const fmtRate = (r) => r.toFixed(Math.round(r * 100) % 10 ? 2 : 1) + '×';

export function initControls(player) {
  const play = $('btnPlay');
  const out = $('rateOut');

  const showRate = (r) => {
    out.textContent = fmtRate(r);
  };
  const setRate = (r) => {
    r = Math.round(Math.min(MAX_RATE, Math.max(MIN_RATE, r)) * 20) / 20;
    settings.set('rate', r);
    player.setRate(r);
    showRate(r);
    if (api.onRate) api.onRate(r);
  };
  player.rate = settings.get('rate');
  showRate(player.rate);

  play.addEventListener('click', () => player.toggle());
  const step = (d) => { if (api.onStep) api.onStep(); player.step(d); };
  $('btnPrev').addEventListener('click', () => step(-1));
  $('btnNext').addEventListener('click', () => step(1));
  $('slower').addEventListener('click', () => setRate(player.rate - 0.1));
  $('faster').addEventListener('click', () => setRate(player.rate + 0.1));

  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable="true"], dialog') && e.key !== 'Escape') return;
    if (document.body.classList.contains('sheet-open') || !player.ready) return;
    // Forward is the reading direction: left in Hebrew, right in English.
    const fwd = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = fwd === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); player.toggle(); }
    else if (e.key === fwd) { e.preventDefault(); step(1); }
    else if (e.key === back) { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setRate(player.rate + 0.1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setRate(player.rate - 0.1); }
  });

  const api = {
    onRate: null,
    /** Called before a jump to the previous/next sentence. */
    onStep: null,
    setPlaying(on) {
      play.classList.toggle('on', on);
      const label = t(on ? 'pause' : 'play');
      play.setAttribute('aria-label', label);
      play.title = label;
    },
  };
  return api;
}
