// Wires the app together: getting a message in, showing it, reading it aloud,
// and the history and settings panels. Each part lives in its own module.

import { importContent, isOnlyLink } from './import/import.js';
import { readClipboard, attachPasteZone, attachGlobalPaste, takeSharedText } from './import/sources.js';
import { renderDoc } from './reader/render.js';
import { buildSentences } from './reader/sentences.js';
import { Follower } from './reader/follow.js';
import { buildParts } from './speech/utterances.js';
import { Player } from './speech/player.js';
import { loadVoices, onVoicesChanged, pickVoice, speechSupported } from './speech/voices.js';
import { settings } from './store/settings.js';
import { history } from './store/history.js';
import { initControls } from './ui/controls.js';
import { initProgress } from './ui/progress.js';
import { initSheet, openSheet, closeSheet, el } from './ui/sheet.js';
import { openHistory } from './ui/history-panel.js';
import { openSettings } from './ui/settings-panel.js';
import { toast } from './ui/dialog.js';

const $ = (id) => document.getElementById(id);
const state = { voices: [], tokens: [], sentences: [], blockLangs: [], docId: null, warnedNoHebrew: false };

// ---- reading engine ------------------------------------------------------------

const follower = new Follower({
  getAutoScroll: () => settings.get('autoScroll'),
  topOffset: () => $('top').getBoundingClientRect().bottom,
  bottomOffset: () => ($('controls').hidden ? 0 : $('controls').getBoundingClientRect().height),
});

let controls = null;
let progress = null;
const player = new Player({
  voiceFor(lang) {
    const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
    if (!v && lang === 'he' && state.voices.length && !state.warnedNoHebrew) {
      state.warnedNoHebrew = true;
      toast('לא נמצא קול עברי במכשיר. הסבר איך להתקין אחד נמצא בהגדרות.', 7000);
    }
    return v;
  },
  partsFor: (sent, fromTi) => buildParts(state.tokens, sent, fromTi, { mathLang: settings.get('mathLang'), blockLangs: state.blockLangs }),
  on: {
    state(on) { controls.setPlaying(on); wakeLock(on); if (!on) savePos(true); },
    sentence(si) { follower.sentence(si); },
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

let lock = null;
async function wakeLock(on) {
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
  if (!tokens.length) { toast('לא נמצא טקסט להקראה בהודעה הזו'); return; }
  if (pos > 0) {
    follower.word(pos);
    requestAnimationFrame(() => follower.reveal(tokens[pos].el, true));
    toast('ממשיך מהמקום שבו עצרת. לחץ על ▶ להמשך.');
  } else {
    scrollTo({ top: 0 });
  }
}

async function handleContent(c) {
  if (!c.html && isOnlyLink(c.text)) {
    toast('התקבל קישור ולא הטקסט עצמו. העתק את ההודעה עם כפתור ההעתקה, ואז לחץ כאן על "הדבק".', 7000);
    return;
  }
  const result = importContent(c);
  if (!result) { toast('לא נמצא טקסט בהדבקה'); return; }
  closeSheet();
  let rec = null;
  try { rec = await history.add({ title: result.title, html: c.html, raw: c.text, text: result.text }); } catch (e) { /* history unavailable */ }
  if (rec) { rec.pos = 0; history.update(rec.id, { pos: 0 }); }
  showDoc(result, rec);
  if (settings.get('autoPlay') && speechSupported() && state.tokens.length) player.play(0);
}

function openRecord(rec) {
  const result = importContent({ html: rec.html || '', text: rec.raw || rec.text || '' });
  if (!result) { toast('לא הצלחתי לפתוח את ההודעה'); return; }
  showDoc(result, rec);
}

function goHome() {
  player.stop();
  follower.clear();
  state.docId = null;
  $('doc').hidden = true;
  $('doc').textContent = '';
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
  box.append(el('h3', { text: 'הודעות אחרונות' }));
  for (const rec of items) {
    box.append(el('button', { class: 'recent-item', onclick: () => openRecord(rec) },
      el('span', { class: 'hist-title', text: rec.title || 'ללא כותרת' }),
      rec.pos > 0 ? el('span', { class: 'hist-meta', text: 'נעצר באמצע' }) : null));
  }
}

// ---- getting text in ------------------------------------------------------------

async function pasteButton() {
  const c = await readClipboard();
  if (c) { handleContent(c); return; }
  const zone = el('div', { class: 'paste-zone', contenteditable: 'true', role: 'textbox', 'aria-label': 'אזור הדבקה', 'data-ph': 'לחיצה ארוכה כאן ← הדבק' });
  attachPasteZone(zone, handleContent);
  openSheet('הדבקת הודעה', el('div', { class: 'paste-sheet' },
    el('p', { class: 'note', text: 'לחץ לחיצה ארוכה בתוך המסגרת ובחר "הדבק". אם מופיעה גם האפשרות "הדבק כטקסט פשוט", אל תבחר בה.' }), zone));
  setTimeout(() => zone.focus(), 250);
}

function testVoice(lang) {
  player.pause();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(lang === 'he' ? 'זוהי דוגמה לקול בעברית, במהירות שבחרת.' : 'This is a sample of the English voice, at your chosen speed.');
  const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang === 'he' ? 'he-IL' : 'en-US';
  u.rate = settings.get('rate');
  speechSynthesis.speak(u);
}

// ---- start ------------------------------------------------------------

function applyFontSize() { document.documentElement.style.setProperty('--fs', settings.get('fontSize') + 'px'); }

function init() {
  initSheet();
  controls = initControls(player);
  progress = initProgress({
    player,
    onSeek: (ti) => { player.seek(ti); follower.reveal(state.tokens[ti].el, true); },
  });
  controls.onRate = () => progress.refresh();
  applyFontSize();

  settings.onChange((k) => {
    if (k === 'fontSize') applyFontSize();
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

  // Tap any word or formula to read from there.
  $('doc').addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]');
    if (!t || (getSelection() && String(getSelection()).length > 1)) return;
    player.seek(+t.dataset.t, true);
  });

  if (!speechSupported()) $('noSpeech').hidden = false;
  loadVoices().then((v) => { state.voices = v; });
  onVoicesChanged((v) => { state.voices = v; });

  addEventListener('pagehide', () => savePos(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePos(true); });

  const shared = takeSharedText();
  if (shared) handleContent(shared);
  else drawRecent();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
