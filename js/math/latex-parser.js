// A small LaTeX parser that turns a formula into a tree the speech module can read aloud.
// It is forgiving: unknown commands become symbols and broken input never throws.
//
// Node types:
//   seq {items}         group {items}       num {v}        var {v}       op {v}
//   text {v}            sym {name}          func {name}    bigop {name}
//   frac {num, den}     sqrt {idx, arg}     accent {acc, arg}
//   scripts {base, sub, sup}                env {name, rows: [[items]]}    prime {}

const FRAC = new Set(['frac', 'dfrac', 'tfrac', 'cfrac']);
const TEXT = new Set(['text', 'textrm', 'textit', 'textbf', 'textnormal', 'mathrm', 'operatorname', 'mbox', 'textsf', 'texttt', 'mathtt']);
const WRAP = new Set(['mathbf', 'boldsymbol', 'bm', 'mathit', 'mathsf', 'mathcal', 'mathbb', 'mathscr', 'mathfrak', 'pmb']);
const ACCENT = new Set(['vec', 'hat', 'widehat', 'bar', 'overline', 'dot', 'ddot', 'tilde', 'widetilde', 'overrightarrow', 'underline', 'check', 'breve']);
const BIGOP = new Set(['sum', 'prod', 'int', 'iint', 'iiint', 'oint', 'lim', 'limsup', 'liminf', 'bigcup', 'bigcap', 'coprod']);
const FUNC = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'log', 'ln', 'lg', 'exp', 'max', 'min', 'det', 'dim', 'deg', 'gcd', 'arg', 'Pr', 'sup', 'inf', 'sgn']);
const SPACE = new Set(['quad', 'qquad', 'enspace', 'thinspace', 'medspace', 'thickspace', 'space', 'displaystyle',
  'textstyle', 'scriptstyle', 'scriptscriptstyle', 'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr',
  'Bigl', 'Bigr', 'biggl', 'biggr', 'nonumber', 'notag', 'limits', 'nolimits', 'middle']);
const SKIP_ARG = new Set(['hspace', 'vspace', 'phantom', 'hphantom', 'vphantom', 'label', 'tag', 'kern', 'mkern', 'color', 'textcolor']);

export function parseLatex(src) {
  const p = new Parser(String(src || ''));
  return { type: 'seq', items: p.seq(null) };
}

class Parser {
  constructor(s) { this.s = s; this.i = 0; }

  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }

  cmdAhead() {
    const m = /^\\([A-Za-z]+)/.exec(this.s.slice(this.i, this.i + 30));
    return m ? m[1] : null;
  }

  seq(stop) {
    const items = [];
    for (let guard = 0; guard < 100000; guard++) {
      this.ws();
      if (this.i >= this.s.length) break;
      const c = this.s[this.i];
      if (c === '}' ) { this.i++; if (stop === '}') break; continue; }
      if (stop === ']' && c === ']') { this.i++; break; }
      if (stop === 'end' && this.cmdAhead() === 'end') break;
      if (c === '^' || c === '_') { this.i++; attach(items, c === '^' ? 'sup' : 'sub', this.arg()); continue; }
      if (c === "'") { this.i++; attach(items, 'sup', { type: 'prime' }); continue; }
      const node = this.atom();
      if (node) items.push(node);
    }
    return items;
  }

  /** The argument of a command or a script: a braced group or a single token. */
  arg() {
    this.ws();
    const c = this.s[this.i];
    if (c === undefined) return { type: 'group', items: [] };
    if (c === '{') { this.i++; return { type: 'group', items: this.seq('}') }; }
    if (c === '\\') return this.command() || { type: 'group', items: [] };
    this.i++;
    if (/[0-9]/.test(c)) return { type: 'num', v: c };
    if (/[A-Za-z]/.test(c)) return { type: 'var', v: c };
    return { type: 'op', v: c };
  }

  raw() {
    this.ws();
    if (this.s[this.i] !== '{') {
      const c = this.s[this.i];
      if (c === undefined) return '';
      this.i++;
      return c;
    }
    let depth = 0;
    const start = this.i + 1;
    for (let j = this.i; j < this.s.length; j++) {
      if (this.s[j] === '\\') { j++; continue; }
      if (this.s[j] === '{') depth++;
      else if (this.s[j] === '}') {
        depth--;
        if (depth === 0) { this.i = j + 1; return this.s.slice(start, j); }
      }
    }
    this.i = this.s.length;
    return this.s.slice(start);
  }

  atom() {
    const s = this.s;
    const c = s[this.i];
    if (c === '{') { this.i++; return { type: 'group', items: this.seq('}') }; }
    if (c === '\\') return this.command();
    if (c === '&') { this.i++; return { type: 'op', v: '&' }; }
    const num = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(this.i, this.i + 40));
    if (num) { this.i += num[0].length; return { type: 'num', v: num[0] }; }
    this.i++;
    if (/[A-Za-z]/.test(c)) return { type: 'var', v: c };
    if (/[֐-׿]/.test(c)) {
      let j = this.i;
      while (j < s.length && /[֐-׿\s]/.test(s[j])) j++;
      const v = c + s.slice(this.i, j);
      this.i = j;
      return { type: 'text', v: v.trim() };
    }
    return { type: 'op', v: c };
  }

  command() {
    const s = this.s;
    const m = /^\\([A-Za-z]+)\*?/.exec(s.slice(this.i, this.i + 40));
    if (!m) {
      const ch = s[this.i + 1] || '';
      this.i += 2;
      if (ch === '\\') return { type: 'op', v: '\\\\' };
      if ('{}%$&#_|'.includes(ch)) return { type: 'op', v: ch === '|' ? '‖' : ch };
      return null; // spacing: \, \; \: \! "\ "
    }
    this.i += m[0].length;
    const name = m[1];
    if (FRAC.has(name)) return { type: 'frac', num: this.arg(), den: this.arg() };
    if (name === 'binom' || name === 'dbinom' || name === 'tbinom') return { type: 'binom', n: this.arg(), k: this.arg() };
    if (name === 'sqrt') {
      this.ws();
      let idx = null;
      if (s[this.i] === '[') { this.i++; idx = { type: 'group', items: this.seq(']') }; }
      return { type: 'sqrt', idx, arg: this.arg() };
    }
    if (TEXT.has(name)) return { type: 'text', v: this.raw() };
    if (WRAP.has(name)) return this.arg();
    if (ACCENT.has(name)) return { type: 'accent', acc: name, arg: this.arg() };
    if (BIGOP.has(name)) return { type: 'bigop', name };
    if (FUNC.has(name)) return { type: 'func', name };
    if (SKIP_ARG.has(name)) { this.raw(); if (name === 'textcolor') return this.arg(); return null; }
    if (SPACE.has(name)) {
      if (name === 'left' || name === 'right' || name === 'middle') {
        this.ws();
        const d = s[this.i];
        if (d === '\\') {
          const dm = /^\\([A-Za-z]+|.)/.exec(s.slice(this.i, this.i + 20));
          this.i += dm[0].length;
          const map = { '{': '{', '}': '}', langle: '⟨', rangle: '⟩', lvert: '|', rvert: '|', vert: '|', '|': '‖', lVert: '‖', rVert: '‖', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉' };
          return map[dm[1]] ? { type: 'op', v: map[dm[1]] } : null;
        }
        this.i++;
        return d === '.' ? null : { type: 'op', v: d };
      }
      return null;
    }
    if (name === 'begin') return this.env(this.raw());
    if (name === 'end') { this.raw(); return null; }
    if (name === 'not') {
      this.ws();
      if (s[this.i] === '=') { this.i++; return { type: 'sym', name: 'neq' }; }
      return { type: 'sym', name: 'not' };
    }
    if (name === 'mathrm' || name === 'rm') return null;
    return { type: 'sym', name };
  }

  env(name) {
    const items = this.seq('end');
    if (this.cmdAhead() === 'end') { this.i += 4; this.raw(); }
    const rows = [[]];
    for (const it of items) {
      if (it.type === 'op' && it.v === '\\\\') rows.push([]);
      else if (it.type === 'op' && it.v === '&') continue;
      else rows[rows.length - 1].push(it);
    }
    return { type: 'env', name: name.replace('*', ''), rows: rows.filter((r) => r.length) };
  }
}

function attach(items, slot, node) {
  let base = items.pop();
  if (!base) base = { type: 'group', items: [] };
  if (base.type === 'scripts' && !base[slot]) { base[slot] = node; items.push(base); return; }
  items.push({ type: 'scripts', base, sub: null, sup: null, [slot]: node });
}
