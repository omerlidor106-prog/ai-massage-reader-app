// Keeps the reading going when the screen is off or the app is in the background, and
// puts play/pause and previous/next sentence in the device's media controls
// (the notification, the lock screen, headphones, keyboard media keys).
//
// Browsers only give a page media controls, and keep it running in the background,
// while it is playing audio. Speech alone does not count, so while reading, a silent
// sound plays on a loop next to it.
//
// Not on Android: Chrome there always stops a page's speech once the page is off screen
// (a deliberate rule in Chrome), so a media notification would only promise what can't
// happen. There, main.js stops cleanly instead and offers to continue on return.

const SILENT_SECONDS = 30;

/** A WAV file of pure silence (8-bit mono, 8 kHz). */
function silentWavUrl(seconds) {
  const rate = 8000;
  const n = rate * seconds;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 128 = silence for 8-bit sound
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/**
 * @param {object} a  what the media buttons do
 * @param {() => void} a.play
 * @param {() => void} a.pause
 * @param {() => void} a.prev
 * @param {() => void} a.next
 * @param {(sec: number) => void} a.seekTo   jump to a time on the media scrubber
 */
export function initMediaControls(a, { keepAlive = true } = {}) {
  const ms = navigator.mediaSession;
  let audio = null;
  let want = false;

  const ensureAudio = () => {
    if (audio) return audio;
    audio = new Audio(silentWavUrl(SILENT_SECONDS));
    audio.loop = true;
    audio.preload = 'auto';
    // If the system stops the silent sound on its own (e.g. briefly for another
    // sound), start it again so the media controls stay.
    audio.addEventListener('pause', () => {
      setTimeout(() => { if (want && audio.paused) audio.play().catch(() => {}); }, 600);
    });
    return audio;
  };

  if (ms) {
    const on = (name, f) => { try { ms.setActionHandler(name, f); } catch (e) { /* not supported here */ } };
    on('play', () => a.play());
    on('pause', () => a.pause());
    on('stop', () => a.pause());
    on('previoustrack', () => a.prev());
    on('nexttrack', () => a.next());
    on('seekto', (d) => { if (d && Number.isFinite(d.seekTime)) a.seekTo(d.seekTime); });
  }

  return {
    /** Call when reading starts or stops. Starting must follow a tap the first time. */
    setPlaying(on) {
      want = on;
      if (on && keepAlive) ensureAudio().play().catch(() => {});
      else if (audio) audio.pause();
      if (ms) ms.playbackState = on ? 'playing' : 'paused';
    },
    setTitle(title, artist) {
      if (!ms || typeof MediaMetadata === 'undefined') return;
      const icon = new URL('icons/icon-512.png', location.href).href;
      ms.metadata = new MediaMetadata({ title: title || artist, artist, artwork: [{ src: icon, sizes: '512x512', type: 'image/png' }] });
    },
    /** Where the reading is, in seconds at normal speed, for the scrubber. */
    setPosition(duration, position, rate) {
      if (!ms || !ms.setPositionState || !(duration > 0)) return;
      try { ms.setPositionState({ duration, position: Math.min(Math.max(0, position), duration), playbackRate: rate }); } catch (e) { /* ignore */ }
    },
  };
}
