// The playback engine inside the Android app. Same job and same controls as
// js/speech/player.js, but the speaking is done by Android itself (ReaderService),
// which keeps going with the screen off and shows the media notification.
//
// This side prepares the whole message as a list of spoken parts, sends it with the
// place to start from, and follows the progress reports that come back. Play/pause and
// previous/next can also come from the notification; the reports keep the page in step.

import { bridge, onNative } from './bridge.js';
import { tokenAt } from '../speech/utterances.js';

export class NativePlayer {
  /** Same options as Player: voiceFor(lang), partsFor(sentence, fromTi), on: {state, sentence, word, end}. */
  constructor({ voiceFor, partsFor, on = {} }) {
    this.voiceFor = voiceFor;
    this.partsFor = partsFor;
    this.on = on;
    this.tokens = [];
    this.sentences = [];
    this.pos = 0;
    this.rate = 1;
    this.playing = false;
    this.finished = false;
    this.q = 0; // which message the reports belong to
    this.parts = null;
    this.json = '';
    this.curS = -1;

    onNative('start', (d) => this._at(d, d && d.offset));
    onNative('word', (d) => this._at(d, d && d.char));
    onNative('sync', (d) => { if (this._mine(d)) { this._at(d, d.char); this._setPlaying(!!d.playing); } });
    onNative('state', (d) => { if (this._mine(d)) this._setPlaying(!!d.playing); });
    onNative('end', (d) => {
      if (!this._mine(d)) return;
      this.finished = true;
      this._setPlaying(false);
      this._emit('end');
    });
  }

  load(tokens, sentences, pos = 0) {
    this.stop();
    this.tokens = tokens;
    this.sentences = sentences;
    this.pos = Math.min(Math.max(0, pos | 0), Math.max(0, tokens.length - 1));
    this.parts = null;
    this.finished = false;
    this.curS = -1;
  }

  get ready() { return this.tokens.length > 0; }

  play(from = this.pos) {
    if (!this.ready) return;
    if (this.finished && from === this.pos) from = 0;
    this.finished = false;
    this._start(from);
  }

  pause() {
    if (!this.playing) return;
    bridge.pause();
    this._setPlaying(false);
  }

  /** Stop and remove the notification (leaving the message). */
  stop() {
    bridge.stop();
    this.q++;
    this._setPlaying(false);
  }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  seek(ti, autoplay = false) {
    if (!this.ready) return;
    this.pos = Math.min(Math.max(0, ti), this.tokens.length - 1);
    this.finished = false;
    this._sentence(this.tokens[this.pos].s);
    this._emit('word', this.pos);
    if (this.playing || autoplay) this._start(this.pos);
  }

  step(delta) {
    if (!this.ready) return;
    const s = this.tokens[this.pos].s;
    let target = s + delta;
    if (delta < 0 && this.pos - this.sentences[s].start > 1) target = s;
    target = Math.min(Math.max(0, target), this.sentences.length - 1);
    this.seek(this.sentences[target].start);
  }

  setRate(r) {
    this.rate = r;
    if (this.playing) bridge.setRate(r);
  }

  /** Voice or formula language changed: prepare the parts again. */
  refresh() {
    this.parts = null;
    if (this.playing) this._start(this.pos);
  }

  // ---- inside ----------------------------------------------------------------

  _emit(name, arg) { const f = this.on[name]; if (f) f(arg); }

  _mine(d) { return d && d.q === this.q; }

  _setPlaying(on) {
    if (this.playing === on) return;
    this.playing = on;
    this._emit('state', on);
  }

  _sentence(s) {
    if (s === this.curS) return;
    this.curS = s;
    this._emit('sentence', s);
  }

  /** Every sentence from its start, as parts {lang, text, map, s}, plus the JSON sent to the app. */
  _build() {
    if (this.parts) return;
    const parts = [];
    this.sentences.forEach((sent, si) => {
      for (const p of this.partsFor(sent, sent.start)) parts.push({ ...p, s: si });
    });
    this.parts = parts;
    this.json = JSON.stringify(parts.map((p) => {
      const v = this.voiceFor(p.lang);
      return { lang: p.lang, voice: v ? v.voiceURI : '', text: p.text, s: p.s };
    }));
  }

  /** The part and character where token ti is spoken. */
  _locate(ti) {
    for (let k = 0; k < this.parts.length; k++) {
      for (const m of this.parts[k].map) if (m.ti >= ti) return { idx: k, off: m.start };
    }
    return { idx: Math.max(0, this.parts.length - 1), off: 0 };
  }

  _start(ti) {
    this._build();
    if (!this.parts.length) return;
    const { idx, off } = this._locate(ti);
    this.pos = ti;
    this.q++;
    bridge.speak(this.json, this.q, idx, off, this.rate);
    this._setPlaying(true);
  }

  _at(d, ci) {
    if (!this._mine(d) || !this.parts) return;
    const p = this.parts[d.idx];
    if (!p || ci == null) return;
    const ti = tokenAt(p, ci);
    if (ti == null || !this.tokens[ti]) return;
    this._sentence(this.tokens[ti].s);
    if (ti !== this.pos) { this.pos = ti; this._emit('word', ti); }
  }
}
