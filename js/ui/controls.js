// The playback bar at the bottom: play/pause, previous/next sentence, and speed.
// Speed changes take effect immediately, from the word being read.

import { settings } from '../store/settings.js';

const $ = (id) => document.getElementById(id);
export const MIN_RATE = 0.5;
export const MAX_RATE = 3;

const fmtRate = (r) => r.toFixed(Math.round(r * 100) % 10 ? 2 : 1) + '×';

export function initControls(player) {
  const play = $('btnPlay');
  const slider = $('rate');
  const out = $('rateOut');

  const showRate = (r) => {
    out.textContent = fmtRate(r);
    slider.value = r;
    slider.setAttribute('aria-valuetext', fmtRate(r));
  };
  const setRate = (r) => {
    r = Math.round(Math.min(MAX_RATE, Math.max(MIN_RATE, r)) * 20) / 20;
    settings.set('rate', r);
    player.setRate(r);
    showRate(r);
  };
  player.rate = settings.get('rate');
  showRate(player.rate);

  play.addEventListener('click', () => player.toggle());
  $('btnPrev').addEventListener('click', () => player.step(-1));
  $('btnNext').addEventListener('click', () => player.step(1));
  $('slower').addEventListener('click', () => setRate(player.rate - 0.1));
  $('faster').addEventListener('click', () => setRate(player.rate + 0.1));
  slider.addEventListener('input', () => setRate(+slider.value));

  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable="true"], dialog') && e.key !== 'Escape') return;
    if (document.body.classList.contains('sheet-open') || !player.ready) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); player.toggle(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); player.step(1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); player.step(-1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setRate(player.rate + 0.1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setRate(player.rate - 0.1); }
  });

  return {
    setPlaying(on) {
      play.classList.toggle('on', on);
      play.setAttribute('aria-label', on ? 'השהה' : 'הקרא');
      play.title = on ? 'השהה' : 'הקרא';
    },
  };
}
