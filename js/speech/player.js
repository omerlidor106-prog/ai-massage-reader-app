// The playback engine: speaks sentence after sentence, reports which word is being read,
// and supports pause, jumping, and changing the speed while reading.
//
// Browsers' own pause/resume is unreliable (especially on Android), so "pause" here
// stops speech and remembers the word; "resume" starts again from that word.

import { tokenAt } from './utterances.js';

const synth = globalThis.speechSynthesis;

/** Pause (ms) when the voice switches language mid-sentence; shorter at higher speeds. */
export const langGap = (rate) => Math.max(80, Math.round(220 / rate));

export class Player {
  /**
   * @param {object} o
   * @param {(lang: string) => SpeechSynthesisVoice|null} o.voiceFor
   * @param {(sent, fromTi) => Array} o.partsFor
   * @param {object} o.on  callbacks: state(playing), word(ti), sentence(si), end()
   */
  constructor({ voiceFor, partsFor, on = {} }) {
    this.voiceFor = voiceFor;
    this.partsFor = partsFor;
    this.on = on;
    this.tokens = [];
    this.sentences = [];
    this.pos = 0;
    this.rate = 1;
    this.playing = false;
    this.gen = 0;
    this.hasBoundary = false;
    this.finished = false;
  }

  load(tokens, sentences, pos = 0) {
    this.stop();
    this.tokens = tokens;
    this.sentences = sentences;
    this.pos = Math.min(Math.max(0, pos | 0), Math.max(0, tokens.length - 1));
    this.finished = false;
  }

  get ready() { return this.tokens.length > 0; }

  play(from = this.pos) {
    if (!this.ready || !synth) return;
    if (this.finished && from === this.pos) from = 0;
    this.finished = false;
    this._start(from);
  }

  pause() {
    if (!this.playing) return;
    this.gen++;
    this.playing = false;
    clearTimeout(this.watchdog);
    clearTimeout(this.rateTimer);
    synth.cancel();
    this._emit('state', false);
  }

  stop() { this.pause(); }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  /** Move to a token; keeps playing if already playing, or starts when `autoplay`. */
  seek(ti, autoplay = false) {
    if (!this.ready) return;
    this.pos = Math.min(Math.max(0, ti), this.tokens.length - 1);
    this.finished = false;
    this._emit('sentence', this.tokens[this.pos].s);
    this._emit('word', this.pos);
    if (this.playing || autoplay) this._start(this.pos);
  }

  /** delta -1: back to the start of this sentence (or the previous one); +1: next sentence. */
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
    if (!this.playing) return;
    clearTimeout(this.rateTimer);
    this.rateTimer = setTimeout(() => { if (this.playing) this._start(this.pos); }, 250);
  }

  /** Re-speak from the current word, e.g. after changing voice or math language. */
  refresh() { if (this.playing) this._start(this.pos); }

  _emit(name, arg) { const f = this.on[name]; if (f) f(arg); }

  _start(ti) {
    const gen = ++this.gen;
    this.playing = true;
    clearTimeout(this.watchdog);
    this._emit('state', true);
    synth.cancel();
    // Android drops a speak() that comes right after cancel(): give it a moment.
    setTimeout(() => {
      if (gen !== this.gen) return;
      if (synth.paused) synth.resume();
      this._sentence(this.tokens[ti].s, ti, gen);
    }, 80);
  }

  _sentence(si, fromTi, gen) {
    if (gen !== this.gen) return;
    if (si >= this.sentences.length) { this._finish(); return; }
    this._emit('sentence', si);
    const parts = this.partsFor(this.sentences[si], fromTi);
    this._part(parts, 0, si, gen);
  }

  _next(si, gen) {
    const n = si + 1;
    if (n >= this.sentences.length) this._finish();
    else this._sentence(n, this.sentences[n].start, gen);
  }

  _part(parts, k, si, gen) {
    if (gen !== this.gen) return;
    if (k >= parts.length) { this._next(si, gen); return; }
    const p = parts[k];
    const u = new SpeechSynthesisUtterance(p.text);
    const v = this.voiceFor(p.lang);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = p.lang === 'he' ? 'he-IL' : 'en-US';
    u.rate = this.rate;
    this.pos = p.map[0].ti;
    this._emit('word', this.pos);

    let done = false;
    const advance = () => {
      if (done || gen !== this.gen) return;
      done = true;
      clearTimeout(this.watchdog);
      // A short breath before the other language's voice starts, so the switch isn't rushed.
      const next = parts[k + 1];
      if (next && next.lang !== p.lang && !next.tight) setTimeout(() => this._part(parts, k + 1, si, gen), langGap(this.rate));
      else this._part(parts, k + 1, si, gen);
    };
    u.onboundary = (e) => {
      if (gen !== this.gen || (e.name && e.name !== 'word')) return;
      this.hasBoundary = true;
      const ti = tokenAt(p, e.charIndex);
      if (ti != null && ti !== this.pos) { this.pos = ti; this._emit('word', ti); }
      armWatchdog();
    };
    u.onend = advance;
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') advance(); };
    // Some engines never report the end of an utterance: don't get stuck on it.
    const armWatchdog = () => {
      clearTimeout(this.watchdog);
      const ms = (p.text.length / (9 * this.rate)) * 1000 + 6000;
      this.watchdog = setTimeout(() => { if (!done && gen === this.gen && !synth.speaking) advance(); else if (!done && gen === this.gen) armWatchdog(); }, ms);
    };
    armWatchdog();
    synth.speak(u);
  }

  _finish() {
    this.playing = false;
    this.finished = true;
    clearTimeout(this.watchdog);
    this._emit('state', false);
    this._emit('end');
  }
}
