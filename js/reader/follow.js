// Shows where the reading is: marks the current sentence, and scrolls the page so it
// stays in view. The word the person tapped to start from gets a brighter mark of its
// own until the reading moves on to the next sentence.
//
// Following: normally the page moves along with the reading. When the person scrolls
// the reading off screen, the page stays where they put it (the reading goes on), until
// they ask to go back (resume), tap a word, jump a sentence (follow), or the reading
// itself arrives at the part they are looking at. A small scroll that keeps the reading
// on screen only holds the following back for a few seconds, so it never fights them.
//
// The marker is painted as one continuous stroke over the whole sentence, spaces
// included (the browser's "highlight" feature). Older browsers fall back to marking
// each word separately. The classes cs/cw are set either way (tests use them).

const HL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function';
const GRACE_MS = 4000;
const SCROLL_KEYS = ['PageUp', 'PageDown', 'Home', 'End'];

export class Follower {
  constructor({ getAutoScroll, topOffset, bottomOffset }) {
    this.getAutoScroll = getAutoScroll;
    this.topOffset = topOffset;
    this.bottomOffset = bottomOffset;
    this.tokens = [];
    this.sentences = [];
    this.curS = -1;
    this.curW = -1;
    this.picked = -1;
    this.manualUntil = 0;
    this.following = true;
    this.autoScrolling = false;
    /** Called whenever the reading or the view moves, with where() as its argument. */
    this.onChange = null;
    if (HL) {
      document.documentElement.classList.add('hl-api');
      this.hlSentence = new Highlight();
      this.hlPicked = new Highlight();
      this.hlPicked.priority = 1;
      CSS.highlights.set('reading', this.hlSentence);
      CSS.highlights.set('picked', this.hlPicked);
    }
    // A scroll the app did not start itself is the person's.
    const takeOver = () => { this.autoScrolling = false; };
    addEventListener('wheel', takeOver, { passive: true });
    addEventListener('touchstart', takeOver, { passive: true });
    addEventListener('keydown', (e) => { if (SCROLL_KEYS.includes(e.key)) takeOver(); });
    addEventListener('scrollend', takeOver);
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this._scrolled(); });
    }, { passive: true });
    addEventListener('resize', () => this._changed());
  }

  load(tokens, sentences) {
    this.clear();
    this.tokens = tokens;
    this.sentences = sentences;
  }

  clear() {
    this._markSentence(this.curS, false);
    this.unpick();
    this.curS = -1;
    this.curW = -1;
    this.following = true;
    this.manualUntil = 0;
    this._changed();
  }

  /** The bright mark on the word the reading starts from (after a tap or a jump). */
  pick(ti) {
    this.unpick();
    const t = this.tokens[ti];
    if (!t) return;
    this.picked = ti;
    t.el.classList.add('cw');
    if (HL) this.hlPicked.add(this._range(t, t));
  }

  unpick() {
    if (this.tokens[this.picked]) this.tokens[this.picked].el.classList.remove('cw');
    this.picked = -1;
    if (HL) this.hlPicked.clear();
  }

  sentence(si) {
    if (si === this.curS) return;
    if (this.tokens[this.picked] && this.tokens[this.picked].s !== si) this.unpick();
    this._markSentence(this.curS, false);
    this.curS = si;
    this._markSentence(si, true);
  }

  word(ti) {
    const t = this.tokens[ti];
    if (!t) return;
    if (t.s !== this.curS) this.sentence(t.s);
    this.curW = ti;
    // The reading has come to the part the person is looking at: follow it again.
    if (!this.following && this._place(t.el) === 0) this.following = true;
    this.reveal(t.el);
    this._changed();
  }

  /** Follow the reading again from its next move (a tap on a word, a sentence jump). */
  follow() {
    this.following = true;
    this.manualUntil = 0;
    this._changed();
  }

  /** Go back to where the reading is now, without touching the reading itself. */
  resume() {
    const el = this.current();
    if (el) this.reveal(el, true);
    this.follow();
  }

  /** The element being read now (or about to be), or null. */
  current() {
    const t = this.tokens[this.curW] || this.tokens[this.picked];
    return t ? t.el : null;
  }

  /** Where the reading is compared with the screen: 'up', 'down', or null (in view, or nothing). */
  where() {
    const el = this.current();
    const p = el && el.isConnected ? this._place(el) : 0;
    return p < 0 ? 'up' : p > 0 ? 'down' : null;
  }

  /** Scroll so the element sits in the comfortable middle band of the screen. */
  reveal(el, force = false) {
    if (force) { this.following = true; this.manualUntil = 0; }
    if (!force && (!this.following || !this.getAutoScroll() || Date.now() < this.manualUntil)) return;
    const r = el.getBoundingClientRect();
    const top = this.topOffset() + 24;
    const bottom = innerHeight - this.bottomOffset() - 24;
    if (r.top >= top && r.bottom <= top + (bottom - top) * 0.75) return;
    const target = Math.max(0, scrollY + r.top - top - (bottom - top) * 0.3);
    if (Math.abs(target - scrollY) < 2) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.autoScrolling = true;
    clearTimeout(this.autoTimer);
    this.autoTimer = setTimeout(() => { this.autoScrolling = false; }, 1500);
    scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' });
  }

  /** -1 above the visible part of the page, 1 below it, 0 at least partly in view. */
  _place(el) {
    const r = el.getBoundingClientRect();
    if (r.bottom <= this.topOffset()) return -1;
    if (r.top >= innerHeight - this.bottomOffset()) return 1;
    return 0;
  }

  _scrolled() {
    const el = this.current();
    if (!this.autoScrolling && el) {
      // Scrolled the reading off screen: stay put. Still on screen: just hold back a moment.
      this.following = this._place(el) === 0;
      this.manualUntil = Date.now() + GRACE_MS;
    }
    this._changed();
  }

  _changed() {
    if (this.onChange) this.onChange(this.where());
  }

  _markSentence(si, on) {
    const s = this.sentences[si];
    if (!s) return;
    for (let i = s.start; i <= s.end; i++) this.tokens[i].el.classList.toggle('cs', on);
    if (!HL) return;
    this.hlSentence.clear();
    if (!on) return;
    // One stroke per run of words that sit together (a sentence never crosses a paragraph,
    // but stay safe with table cells and the like).
    let first = this.tokens[s.start];
    for (let i = s.start + 1; i <= s.end + 1; i++) {
      const t = this.tokens[i];
      const prev = this.tokens[i - 1];
      if (i > s.end || t.block !== prev.block || t.cell !== prev.cell) {
        this.hlSentence.add(this._range(first, prev));
        first = t;
      }
    }
  }

  _range(a, b) {
    const r = document.createRange();
    r.setStartBefore(a.el);
    r.setEndAfter(b.el);
    return r;
  }
}
