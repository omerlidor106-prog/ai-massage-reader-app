// Shows where the reading is: marks the current sentence, and scrolls the page so it
// stays in view. The word the person tapped to start from gets a brighter mark of its
// own until the reading moves on to the next sentence. If the person scrolls by hand,
// it waits a few seconds before taking over again, so it never fights them.
//
// The marker is painted as one continuous stroke over the whole sentence, spaces
// included (the browser's "highlight" feature). Older browsers fall back to marking
// each word separately. The classes cs/cw are set either way (tests use them).

const HL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function';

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
    if (HL) {
      document.documentElement.classList.add('hl-api');
      this.hlSentence = new Highlight();
      this.hlPicked = new Highlight();
      this.hlPicked.priority = 1;
      CSS.highlights.set('reading', this.hlSentence);
      CSS.highlights.set('picked', this.hlPicked);
    }
    const manual = () => { this.manualUntil = Date.now() + 4000; };
    addEventListener('wheel', manual, { passive: true });
    addEventListener('touchmove', manual, { passive: true });
    addEventListener('keydown', (e) => { if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) manual(); });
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
    this.reveal(t.el);
  }

  /** Scroll so the element sits in the comfortable middle band of the screen. */
  reveal(el, force = false) {
    if (!force && (!this.getAutoScroll() || Date.now() < this.manualUntil)) return;
    const r = el.getBoundingClientRect();
    const top = this.topOffset() + 24;
    const bottom = innerHeight - this.bottomOffset() - 24;
    if (r.top >= top && r.bottom <= top + (bottom - top) * 0.75) return;
    const target = scrollY + r.top - top - (bottom - top) * 0.3;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' });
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
