// Checks how formulas are read aloud in Hebrew and English.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speakLatexText as say, speakLatex } from '../js/math/latex-speech.js';

test('fraction and units, Hebrew', () => {
  assert.equal(say('k = \\frac{1}{4\\pi\\varepsilon_0} = 9 \\times 10^9\\text{ N}\\cdot\\text{m}^2/\\text{C}^2', 'he'),
    'קֵיי שווה 1 חלקי 4 פַּאי אֶפְּסִילוֹן 0 שווה 9 כפול 10 בחזקת 9 ניוטון כפול מטר בריבוע חלקי קולון בריבוע');
});
test('micro prefix and negative power, English', () => {
  assert.equal(say('q_1 = +2\\ \\mu\\text{C} = +2 \\times 10^{-6}\\text{ C}', 'en'),
    'q 1 equals plus 2 micro coulombs equals plus 2 times 10 to the power of minus 6 coulombs');
});
test('function notation inside a fraction stays simple', () => {
  assert.equal(say('V(r) = \\frac{U(r)}{q_0}', 'en'), 'V of r equals U of r over q 0');
});
test('sum with limits', () => {
  assert.equal(say('\\sum_{i=1}^{N} V_i', 'en'), 'the sum from i equals 1 to N, of V i');
});
test('square root of a sum', () => {
  assert.equal(say('\\sqrt{x^2 + y^2}', 'he'), 'שורש של אִיקְס בריבוע ועוד וַוי בריבוע, סוף שורש');
});
test('limit', () => {
  assert.equal(say('\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1', 'en'), 'the limit as x approaches 0, of sine x over x equals 1');
});
test('broken input never throws', () => {
  for (const s of ['\\frac{', '}}}', '\\left(', '^_^', '\\begin{cases} x & y \\\\ z']) assert.equal(typeof say(s, 'he'), 'string');
});
test('short English labels: the English word, in the formula\'s own voice', () => {
  assert.equal(say('W^{ext}_{BA}', 'he'), 'דַאבֶּל יוּ אֶקְסְט בִּי אֵיי');
  assert.equal(say('W^{\\text{ext}}_{BA}', 'en'), 'W ext B ay');
  assert.equal(say('F_{\\text{net}}', 'he'), 'אֶף נֶט');
  assert.equal(say('q_{in}', 'he'), 'קְיוּ אִין');
  assert.equal(say('U_{\\text{AB}}', 'he'), 'יוּ אֵיי בִּי');
  assert.equal(say('e^{ix}', 'en'), 'e to the power of i x');
});
test('a short label does not switch voices', () => {
  assert.deepEqual(speakLatex('W^{ext}_{BA}', 'he').map((s) => s.lang), ['he']);
  assert.deepEqual(speakLatex('E_{\\text{photon}}', 'he').map((s) => s.lang), ['he', 'en']);
});
