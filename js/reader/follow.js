// Shows where the reading is: marks the current sentence and word, and scrolls the page
// so they stay in view. If the person scrolls by hand, it waits a few seconds before
// taking over again, so it never fights them.

export class Follower {
  constructor({ getAutoScroll, topOffset, bottomOffset }) {
    this.getAutoScroll = getAutoScroll;
    this.topOffset = topOffset;
    this.bottomOffset = bottomOffset;
    this.tokens = [];
    this.sentences = [];
    this.curS = -1;
    this.curW = -1;
    this.manualUntil = 0;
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
    if (this.tokens[this.curW]) this.tokens[this.curW].el.classList.remove('cw');
    this.curS = -1;
    this.curW = -1;
  }

  sentence(si) {
    if (si === this.curS) return;
    this._markSentence(this.curS, false);
    this.curS = si;
    this._markSentence(si, true);
  }

  word(ti) {
    const t = this.tokens[ti];
    if (!t) return;
    if (t.s !== this.curS) this.sentence(t.s);
    if (this.tokens[this.curW]) this.tokens[this.curW].el.classList.remove('cw');
    this.curW = ti;
    t.el.classList.add('cw');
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
  }
}
