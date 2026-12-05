// Wires the app together: getting a message in, showing it, reading it aloud (also in
// the background, with the device's media controls), and the panels. Each part lives
// in its own module.

import { importContent, isOnlyLink } from './import/import.js';
import { readClipboard, attachPasteZone, attachGlobalPaste, takeSharedText } from './import/sources.js';
import { renderDoc } from './reader/render.js';
import { buildSentences } from './reader/sentences.js';
import { Follower } from './reader/follow.js';
import { buildParts } from './speech/utterances.js';
import { Player } from './speech/player.js';
import { NativePlayer } from './android/native-player.js';
import { isNative, call } from './android/bridge.js';
import { initAndroidShell, speakSample } from './android/shell.js';
import { initMediaControls } from './speech/background.js';
import { loadVoices, onVoicesChanged, pickVoice, speechSupported } from './speech/voices.js';
import { settings } from './store/settings.js';
import { history } from './store/history.js';
import { initControls } from './ui/controls.js';
import { initProgress } from './ui/progress.js';
import { initSheet, openSheet, closeSheet, isSheetOpen, el } from './ui/sheet.js';
import { openHistory } from './ui/history-panel.js';
import { openSettings } from './ui/settings-panel.js';
import { toast } from './ui/dialog.js';
import { initDock } from './ui/dock.js';
import { initWhere } from './ui/where.js';
import { applyTheme } from './ui/theme.js';
import { initTextSize, applyFontSize } from './ui/text-size.js';
import { t, applyLanguage } from './i18n/i18n.js';

const $ = (id) => document.getElementById(id);
// Chrome on Android stops a page's speech whenever the page is off screen.
// (Inside the Android app, Android itself speaks, so it keeps going.)
const STOPS_WHEN_HIDDEN = !isNative && /Android/i.test(navigator.userAgent);
const state = { voices: [], tokens: [], sentences: [], blockLangs: [], docId: null, warnedNoHebrew: false };

// ---- reading engine ------------------------------------------------------------

const follower = new Follower({
  getAutoScroll: () => settings.get('autoScroll'),
  topOffset: () => $('top').getBoundingClientRect().bottom,
  bottomOffset: () => (dock ? dock.height() : 0),
});

let controls = null;
let progress = null;
let dock = null;
let media = null;
let where = null;
const player = new (isNative ? NativePlayer : Player)({
  voiceFor(lang) {
    const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
    if (!v && lang === 'he' && state.voices.length && !state.warnedNoHebrew) {
      state.warnedNoHebrew = true;
      toast(t('toastNoHebrew'), 7000);
    }
    return v;
  },
  partsFor: (sent, fromTi) => buildParts(state.tokens, sent, fromTi, { mathLang: settings.get('mathLang'), blockLangs: state.blockLangs }),
  on: {
    state(on) { controls.setPlaying(on); media.setPlaying(on); syncMedia(); wakeLock(on); if (!on) savePos(true); },
    sentence(si) { follower.sentence(si); syncMedia(); },
    word(ti) { follower.word(ti); progress.update(ti); savePos(false); },
    end() { savePos(true, 0); progress.done(); },
  },
});

let lastSave = 0;
function savePos(force, pos = player.pos) {
  if (!state.docId) return;
  const now = Date.now();
  if (!force && now - lastSave < 3000) return;
  lastSave = now;
  history.update(state.docId, { pos, updatedAt: now });
}

/** Tell the device's media controls where the reading is (for their progress bar). */
function syncMedia() {
  if (!state.tokens.length) return;
  const { duration, position } = progress.timing(player.pos);
  media.setPosition(duration, position, player.rate);
}

let lock = null;
async function wakeLock(on) {
  if (isNative) { call('keepScreenOn', on); return; }
  try {
    if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) { /* not allowed: fine */ }
}

// ---- showing a message ------------------------------------------------------------

function showDoc(result, rec) {
  player.stop();
  const { tokens, blockLangs } = renderDoc(result.doc, $('doc'));
  state.tokens = tokens;
  state.blockLangs = blockLangs;
  state.sentences = buildSentences(tokens);
  state.docId = rec ? rec.id : null;
  follower.load(tokens, state.sentences);
  progress.load(tokens);
  const pos = rec && rec.pos > 0 && rec.pos < tokens.length ? rec.pos : 0;
  player.load(tokens, state.sentences, pos);
  progress.update(pos);
  $('empty').hidden = true;
  $('doc').hidden = false;
  $('controls').hidden = false;
  document.body.classList.add('has-doc');
  if (dock.pinned()) dock.open();
  requestAnimationFrame(() => where.refresh());
  media.setTitle((rec && rec.title) || result.title, t('appName'));
  call('setTitle', (rec && rec.title) || result.title || '');
  if (!tokens.length) { toast(t('toastNoText')); return; }
  if (pos > 0) {
    follower.word(pos);
    follower.pick(pos);
    dock.open();
    requestAnimationFrame(() => follower.reveal(tokens[pos].el, true));
    toast(t('toastResume'));
  } else {
    scrollTo({ top: 0 });
  }
}

async function handleContent(c) {
  if (!c.html && isOnlyLink(c.text)) {
    toast(t('toastLinkOnly'), 7000);
    return;
  }
  const result = importContent(c);
  if (!result) { toast(t('toastPasteEmpty')); return; }
  closeSheet();
  let rec = null;
  try { rec = await history.add({ title: result.title, html: c.html, raw: c.text, text: result.text }); } catch (e) { /* history unavailable */ }
  if (rec) { rec.pos = 0; history.update(rec.id, { pos: 0 }); }
  showDoc(result, rec);
  if (settings.get('autoStart') && speechSupported() && state.tokens.length) player.play(0);
  else if (state.tokens.length) dock.open();
}

function openRecord(rec) {
  const result = importContent({ html: rec.html || '', text: rec.raw || rec.text || '' });
  if (!result) { toast(t('toastOpenFail')); return; }
  showDoc(result, rec);
}

function goHome() {
  player.stop();
  follower.clear();
  state.docId = null;
  $('doc').hidden = true;
  $('doc').textContent = '';
  dock.close(true);
  $('controls').hidden = true;
  $('empty').hidden = false;
  document.body.classList.remove('has-doc');
  drawRecent();
  scrollTo({ top: 0 });
}

async function drawRecent() {
  const box = $('recent');
  const items = (await history.list()).slice(0, 4);
  box.textContent = '';
  if (!items.length) return;
  box.append(el('h3', { text: t('recent') }));
  for (const rec of items) {
    box.append(el('button', { class: 'recent-item', onclick: () => openRecord(rec) },
      el('span', { class: 'hist-title', text: rec.title || t('untitled') }),
      rec.pos > 0 ? el('span', { class: 'hist-meta', text: t('stoppedMid') }) : null));
  }
}

// ---- getting text in ------------------------------------------------------------

async function pasteButton() {
  const c = await readClipboard();
  if (c) { handleContent(c); return; }
  const zone = el('div', { class: 'paste-zone', contenteditable: 'true', role: 'textbox', 'aria-label': t('pasteArea'), 'data-ph': t('pasteHere') });
  attachPasteZone(zone, handleContent);
  openSheet(t('pasteSheetTitle'), el('div', { class: 'paste-sheet' },
    el('p', { class: 'note', text: t('pasteSheetNote') }), zone));
  setTimeout(() => zone.focus(), 250);
}

function testVoice(lang) {
  player.pause();
  if (isNative) {
    const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
    speakSample(t(lang === 'he' ? 'sampleHe' : 'sampleEn'), lang, v ? v.voiceURI : '', settings.get('rate'));
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t(lang === 'he' ? 'sampleHe' : 'sampleEn'));
  const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang === 'he' ? 'he-IL' : 'en-US';
  u.rate = settings.get('rate');
  speechSynthesis.speak(u);
}

// ---- start ------------------------------------------------------------

/** Jump to a word and give it the bright "start here" mark. */
function startFrom(ti, autoplay) {
  follower.follow();
  player.seek(ti, autoplay);
  follower.pick(ti);
}

function init() {
  applyTheme();
  applyLanguage();
  initSheet();
  controls = initControls(player);
  dock = initDock({ isPlaying: () => player.playing });
  progress = initProgress({
    player,
    onSeek: (ti) => { startFrom(ti); follower.reveal(state.tokens[ti].el, true); },
    onNow: () => follower.resume(),
  });
  where = initWhere({ follower, progress, getTokens: () => state.tokens,
    topOffset: () => $('top').getBoundingClientRect().bottom, bottomOffset: () => dock.height() });
  controls.onRate = () => { progress.refresh(); syncMedia(); };
  controls.onStep = () => follower.follow();
  media = initMediaControls({
    play: () => player.play(),
    pause: () => player.pause(),
    prev: () => { follower.follow(); player.step(-1); },
    next: () => { follower.follow(); player.step(1); },
    seekTo: (sec) => { if (player.ready) startFrom(progress.tokenAtTime(sec)); },
  }, { keepAlive: !STOPS_WHEN_HIDDEN && !isNative });
  initAndroidShell({
    onShare: (text) => handleContent({ html: '', text }),
    onBack: () => { if (isSheetOpen()) { closeSheet(); return true; } return false; },
  });
  initTextSize();

  settings.onChange((k) => {
    if (k === 'fontSize') applyFontSize();
    if (k === 'theme') applyTheme();
    if (k === 'uiLang') {
      applyLanguage();
      controls.setPlaying(player.playing);
      progress.relabel();
      if ($('doc').hidden) drawRecent();
    }
    if (k === 'mathLang' || k === 'voiceHe' || k === 'voiceEn') player.refresh();
  });

  attachPasteZone($('pasteZone'), handleContent);
  attachGlobalPaste(handleContent);
  $('btnPaste').addEventListener('click', pasteButton);
  $('btnHistory').addEventListener('click', () => openHistory({
    onOpen: openRecord,
    onDeleted: (id) => { if (id === null || id === state.docId) state.docId = null; if ($('doc').hidden) drawRecent(); },
  }));
  $('btnSettings').addEventListener('click', () => openSettings({ voices: state.voices, onTest: testVoice }));
  $('brand').addEventListener('click', goHome);

  // Tap any word or formula to read from there (this also tucks the buttons away).
  $('doc').addEventListener('click', (e) => {
    dock.close();
    const w = e.target.closest('[data-t]');
    if (!w || (getSelection() && String(getSelection()).length > 1)) return;
    startFrom(+w.dataset.t, true);
  });

  if (!speechSupported()) $('noSpeech').hidden = false;
  loadVoices().then((v) => { state.voices = v; });
  onVoicesChanged((v) => { state.voices = v; });

  addEventListener('pagehide', () => savePos(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Stop cleanly (remembering the word) rather than let the browser cut it off.
      if (STOPS_WHEN_HIDDEN && player.playing) { player.pause(); state.stoppedHidden = true; }
      savePos(true);
      return;
    }
    if (state.stoppedHidden) {
      state.stoppedHidden = false;
      follower.pick(player.pos);
      dock.open();
      toast(t('toastStoppedHidden'), 6000);
      return;
    }
    // Back on screen: if the speech was stopped while we were away, pick it up again.
    setTimeout(() => {
      if (player.playing && !speechSynthesis.speaking && !speechSynthesis.pending) player.refresh();
    }, 1500);
  });

  const shared = takeSharedText();
  if (shared) handleContent(shared);
  else drawRecent();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
