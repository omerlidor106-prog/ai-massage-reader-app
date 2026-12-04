// Finds the device's Hebrew and English voices: the browser's, or inside the Android
// app, the device's own speech engine (same shape: name, lang, voiceURI, localService).

import { isNative, bridge, onNative } from '../android/bridge.js';

const synth = globalThis.speechSynthesis;

export const speechSupported = () => isNative || (!!synth && typeof SpeechSynthesisUtterance !== 'undefined');

function nativeVoices() {
  let list = [];
  try { list = JSON.parse(bridge.voices() || '[]'); } catch (e) { /* not ready */ }
  return list.map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.name, localService: v.local, quality: v.quality, default: false }));
}

/** Voices load lazily on most browsers: wait for them, but never forever. */
export function loadVoices(timeout = 2500) {
  if (isNative) {
    // The device's speech engine starts up in the background: ask again for a few seconds.
    return new Promise((resolve) => {
      const end = Date.now() + 6000;
      const tryNow = () => {
        const v = nativeVoices();
        if (v.length || Date.now() > end) resolve(v);
        else setTimeout(tryNow, 300);
      };
      tryNow();
    });
  }
  return new Promise((resolve) => {
    if (!speechSupported()) return resolve([]);
    const now = synth.getVoices();
    if (now.length) return resolve(now);
    let done = false;
    const finish = () => { if (done) return; done = true; resolve(synth.getVoices()); };
    synth.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, timeout);
  });
}

export function onVoicesChanged(cb) {
  if (isNative) { onNative('voices', () => cb(nativeVoices())); return; }
  if (speechSupported()) synth.addEventListener('voiceschanged', () => cb(synth.getVoices()));
}

const isLang = (v, lang) => {
  const l = (v.lang || '').toLowerCase().replace('_', '-');
  return lang === 'he' ? /^(he|iw)(-|$)/.test(l) : /^en(-|$)/.test(l);
};

export function voicesFor(voices, lang) {
  return voices.filter((v) => isLang(v, lang));
}

/** The chosen voice if it still exists, otherwise the most natural-sounding default. */
export function pickVoice(voices, lang, preferredURI) {
  const list = voicesFor(voices, lang);
  if (!list.length) return null;
  const chosen = preferredURI && list.find((v) => v.voiceURI === preferredURI);
  if (chosen) return chosen;
  const score = (v) => {
    let s = 0;
    const name = (v.name || '').toLowerCase();
    if (lang === 'en' && /en-us/i.test(v.lang)) s += 4;
    if (/natural|neural|online|premium|enhanced/.test(name)) s += 3;
    if (/google/.test(name)) s += 2;
    if (v.quality) s += v.quality >= 400 ? 2 : 0; // Android's own quality rating
    if (v.localService) s += 1;
    if (v.default) s += 1;
    return s;
  };
  return [...list].sort((a, b) => score(b) - score(a))[0];
}
