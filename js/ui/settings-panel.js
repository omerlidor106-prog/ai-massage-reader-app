// The settings panel: voices, how formulas are read, text size, scrolling.

import { settings } from '../store/settings.js';
import { voicesFor, pickVoice } from '../speech/voices.js';
import { openSheet, el } from './sheet.js';

/**
 * @param {object} o
 * @param {SpeechSynthesisVoice[]} o.voices
 * @param {(lang) => void} o.onTest   speak a short sample in that language
 */
export function openSettings({ voices, onTest }) {
  const s = settings.all();

  const radio = (name, value, label, checked) => el('label', { class: 'choice' },
    el('input', { type: 'radio', name, value, checked, onchange: () => settings.set(name, value) }), el('span', { text: label }));

  const toggle = (key, label) => el('label', { class: 'switch' },
    el('span', { text: label }),
    el('input', { type: 'checkbox', role: 'switch', checked: s[key], onchange: (e) => settings.set(key, e.target.checked) }));

  const voiceRow = (lang, key, label) => {
    const list = voicesFor(voices, lang);
    const current = pickVoice(voices, lang, s[key]);
    const sel = el('select', { 'aria-label': label, onchange: (e) => settings.set(key, e.target.value) },
      list.map((v) => el('option', { value: v.voiceURI, text: `${v.name} (${v.lang})`, selected: current && v.voiceURI === current.voiceURI })));
    const test = el('button', { class: 'btn', text: 'נסה', onclick: () => onTest(lang) });
    if (!list.length) {
      return el('div', { class: 'field' }, el('span', { class: 'label', text: label }),
        el('p', { class: 'warn', text: lang === 'he' ? NO_HEBREW : 'לא נמצא קול באנגלית במכשיר הזה.' }));
    }
    return el('div', { class: 'field' }, el('span', { class: 'label', text: label }), el('div', { class: 'row' }, sel, test));
  };

  const size = el('input', { type: 'range', min: 15, max: 28, step: 1, value: s.fontSize, 'aria-label': 'גודל טקסט',
    oninput: (e) => settings.set('fontSize', +e.target.value) });

  const body = el('div', { class: 'settings' },
    el('fieldset', { class: 'field' }, el('legend', { class: 'label', text: 'שפת ההקראה של משוואות' }),
      el('div', { class: 'choices' },
        radio('mathLang', 'auto', 'לפי הטקסט שמסביב', s.mathLang === 'auto'),
        radio('mathLang', 'he', 'עברית', s.mathLang === 'he'),
        radio('mathLang', 'en', 'אנגלית', s.mathLang === 'en'))),
    voiceRow('he', 'voiceHe', 'קול בעברית'),
    voiceRow('en', 'voiceEn', 'קול באנגלית'),
    el('div', { class: 'field' }, el('span', { class: 'label', text: 'גודל טקסט' }), el('div', { class: 'row size' }, el('span', { text: 'א', class: 'small-a' }), size, el('span', { text: 'א', class: 'big-a' }))),
    toggle('autoScroll', 'גלילה אוטומטית אחרי ההקראה'),
    toggle('autoPlay', 'להתחיל להקריא מיד אחרי הדבקה'),
    el('details', { class: 'help' }, el('summary', { text: 'קיצורי מקלדת (במחשב)' }),
      el('ul', {}, ...KEYS.map((k) => el('li', { text: k })))),
  );
  openSheet('הגדרות', body);
}

const NO_HEBREW = 'לא נמצא קול עברי במכשיר. באנדרואיד: הגדרות ← ניהול כללי ← שפה וקלט ← המרת טקסט לדיבור. בחר במנוע של Google, לחץ על גלגל השיניים שלידו, ובחר "התקנת נתוני קול" ← עברית. אחר כך סגור ופתח את האפליקציה מחדש.';

const KEYS = [
  'מקש הרווח: הפעלה והשהיה',
  'חץ שמאלה: המשפט הבא',
  'חץ ימינה: המשפט הקודם',
  'חץ למעלה או למטה: מהירות',
  'צירוף המקשים Ctrl+V: הדבקת הודעה חדשה',
];
