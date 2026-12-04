// Checks that formulas are found inside ordinary text (with and without $ markers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitInlineMath } from '../js/import/inline-math.js';

const show = (s) => splitInlineMath(s).map((p) => (p.t === 'math' ? `[${p.tex}]` : p.text)).join('');

const cases = [
  ['הכוח החשמלי \\vec{F} והשדה', 'הכוח החשמלי [\\vec{F}] והשדה'],
  ['מסומנת באותיות W_{ab} (מלשון עבודה, מנקודה a לנקודה b) ונמדדת (\\text{J}).', 'מסומנת באותיות [W_{ab}] (מלשון עבודה, מנקודה [a] לנקודה [b]) ונמדדת ([\\text{J}]).'],
  ['של מטען (1\\text{ V} = 1\\text{ J/C}). הפוטנציאל', 'של מטען ([1\\text{ V} = 1\\text{ J/C}]). הפוטנציאל'],
  ['קטנה (U_b < U_a), ולכן', 'קטנה ([U_b < U_a]), ולכן'],
  ['ירדה ב-6\\text{ J}).', 'ירדה ב-[6\\text{ J}]).'],
  ['זוג q_1 = +2\\ \\mu\\text{C} ו-q_2 = -3\\ \\mu\\text{C} הנמצאים', 'זוג [q_1 = +2\\ \\mu\\text{C}] ו-[q_2 = -3\\ \\mu\\text{C}] הנמצאים'],
  ['זה מזה (r \\to \\infty), ולכן', 'זה מזה ([r \\to \\infty]), ולכן'],
  ['ראה PDF של Claude בדף 4.', 'ראה PDF של Claude בדף 4.'],
  ['The force $F = ma$ costs $5 and $10.', 'The force [F = ma] costs $5 and $10.'],
  ['English text with \\vec{F} acting on a body.', 'English text with [\\vec{F}] acting on a body.'],
  ['link https://example.com/?a=1 here', 'link https://example.com/?a=1 here'],
];

for (const [input, want] of cases) {
  test(input.slice(0, 40), () => assert.equal(show(input), want));
}
