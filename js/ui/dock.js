// The playback buttons at the bottom, tucked away so the message gets the whole screen.
// While tucked away, only a small handle shows at the bottom edge, with a thin line
// that shows how far the reading has got.
//
// Open:  tap the handle, swipe up on it, or rest the mouse on it.
// Close: swipe down on the buttons, tap the grip at their top, tap the text,
//        move the mouse away, or leave them alone for a few seconds while reading.
// Pin:   the pin button keeps them open until it is tapped again (remembered).

import { settings } from '../store/settings.js';

const $ = (id) => document.getElementById(id);
const IDLE_MS = 5000;
const LEAVE_MS = 700;

export function initDock({ isPlaying }) {
  const box = $('controls');
  const handle = $('dockHandle');
  const panel = $('dockPanel');
  let idleTimer = 0;
  let leaveTimer = 0;
  let hovering = false;

  const isOpen = () => box.classList.contains('open');
  const pinned = () => !!settings.get('dockPinned');
  const pinBtn = $('dockPin');
  const showPin = () => {
    box.classList.toggle('pinned', pinned());
    pinBtn.setAttribute('aria-pressed', String(pinned()));
  };
  showPin();
  pinBtn.addEventListener('click', () => {
    settings.set('dockPinned', !pinned());
    showPin();
    if (pinned()) open(); else armIdle();
  });

  function open() {
    clearTimeout(leaveTimer);
    if (!isOpen()) {
      box.classList.add('open');
      document.body.classList.add('dock-open');
      handle.setAttribute('aria-expanded', 'true');
    }
    armIdle();
  }

  /** Tuck away, unless pinned (force: also when pinned, e.g. leaving the message). */
  function close(force = false) {
    clearTimeout(idleTimer);
    clearTimeout(leaveTimer);
    if (!isOpen() || (pinned() && !force)) return;
    box.classList.remove('open');
    document.body.classList.remove('dock-open');
    handle.setAttribute('aria-expanded', 'false');
    if (panel.contains(document.activeElement)) handle.focus({ preventScroll: true });
  }

  // Tuck away after a few quiet seconds, but only while reading: when paused, the
  // buttons stay so the play button is right there.
  function armIdle() {
    clearTimeout(idleTimer);
    if (pinned()) return;
    idleTimer = setTimeout(() => {
      if (isPlaying() && !hovering && !panel.contains(document.activeElement)) close();
      else if (isOpen()) armIdle();
    }, IDLE_MS);
  }

  // The handle: tap, swipe up, or mouse hover.
  handle.addEventListener('click', open);
  handle.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') open(); });
  let y0 = null;
  handle.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  handle.addEventListener('touchmove', (e) => {
    if (y0 != null && y0 - e.touches[0].clientY > 12) { y0 = null; open(); }
  }, { passive: true });

  // The open panel: any use keeps it open; swipe down or the grip closes it.
  $('dockGrip').addEventListener('click', () => close());
  panel.addEventListener('pointerdown', armIdle);
  panel.addEventListener('input', armIdle);
  panel.addEventListener('focusin', open);
  panel.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    hovering = true;
    clearTimeout(leaveTimer);
  });
  panel.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    hovering = false;
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => close(), LEAVE_MS);
  });
  let py0 = null;
  panel.addEventListener('touchstart', (e) => {
    py0 = e.target.closest('input[type=range]') ? null : e.touches[0].clientY;
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (py0 != null && e.touches[0].clientY - py0 > 36) { py0 = null; close(); }
  }, { passive: true });

  return {
    open,
    close,
    isOpen,
    pinned,
    /** How much of the bottom of the screen it covers right now. */
    height: () => (box.hidden ? 0 : (isOpen() ? panel : handle).getBoundingClientRect().height),
  };
}
