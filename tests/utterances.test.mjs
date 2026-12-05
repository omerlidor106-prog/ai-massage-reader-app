// Checks how a sentence is cut into parts for the voices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildParts } from '../js/speech/utterances.js';

const word = (text, lang) => ({ kind: 'word', text, lang, block: 0 });
const math = (tex) => ({ kind: 'math', tex, block: 0 });
const parts = (tokens) => buildParts(tokens, { start: 0, end: tokens.length - 1 }, 0, { mathLang: 'auto', blockLangs: ['he'] });

test('inside a formula the voice changes without an added pause', () => {
  const p = parts([word('האנרגיה', 'he'), math('E_{\\text{photon}}'), word('גדלה', 'he')]);
  assert.deepEqual(p.map((x) => [x.lang, x.text, !!x.tight]), [
    ['he', 'האנרגיה אִי', false], ['en', 'photon,', true], ['he', 'גדלה', false]]); // a breath only after the formula
});

test('between words in different languages there is still a pause', () => {
  const p = parts([word('בשפה', 'he'), word('Python', 'en'), word('כדי', 'he')]);
  assert.deepEqual(p.map((x) => x.text), ['בשפה,', 'Python,', 'כדי']);
});

test('a short label stays in one voice with the words around it', () => {
  const p = parts([word('המטען', 'he'), math('q_{in}'), word('הכלוא', 'he')]);
  assert.deepEqual(p.map((x) => x.text), ['המטען קְיוּ אִין הכלוא']);
});
