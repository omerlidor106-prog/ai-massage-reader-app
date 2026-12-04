// Groups tokens into sentences: the unit the reader highlights and the step for
// "previous / next". Long sentences are cut at commas so each spoken piece stays short,
// which keeps highlighting and speed changes responsive on every device.

const END_RE = /[.!?…:;]["'״”)\]]*$/;
const LIST_NUM_RE = /^\d+\.$/;
const COMMA_RE = /[,،]["'״”)\]]*$/;

export function buildSentences(tokens, maxLen = 180) {
  const sentences = [];
  let cur = null;
  let len = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = tokens[i - 1];
    const newBlock = !prev || prev.block !== t.block || prev.cell !== t.cell || t.display || prev.display;
    const ended = prev && prev.kind === 'word' && END_RE.test(prev.text) && !LIST_NUM_RE.test(prev.text);
    const longAtComma = len > maxLen && prev && prev.kind === 'word' && COMMA_RE.test(prev.text);
    if (!cur || newBlock || ended || longAtComma || len > maxLen * 1.7) {
      cur = { start: i, end: i };
      sentences.push(cur);
      len = 0;
    }
    cur.end = i;
    t.s = sentences.length - 1;
    len += (t.kind === 'word' ? t.text.length : Math.min(40, t.tex.length)) + 1;
  }
  return sentences;
}
