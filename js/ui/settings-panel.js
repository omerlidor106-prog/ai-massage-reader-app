// The settings panel: app language, light/dark, voices, how formulas are read,
// text size, scrolling.

import { settings } from '../store/settings.js';
import { voicesFor, pickVoice } from '../speech/voices.js';
import { openSheet, el } from './sheet.js';
import { t } from '../i18n/i18n.js';
import { isNative, nativeVersion, APK_URL } from '../android/bridge.js';
import { MIN_SIZE, MAX_SIZE } from './text-size.js';

/**
 * @param {object} o
 * @param {SpeechSynthesisVoice[]} o.voices
 * @param {(lang) => void} o.onTest   speak a short sample in that language
 */
export function openSettings(o) {
  const { voices, onTest } = o;
  const s = settings.all();

  const radio = (name, value, label, after) => el('label', { class: 'choice' },
    el('input', { type: 'radio', name, value, checked: s[name] === value, onchange: () => { settings.set(name, value); if (after) after(); } }),
    el('span', { text: label }));

  const group = (label, ...choices) => el('fieldset', { class: 'field' },
    el('legend', { class: 'label', text: label }), el('div', { class: 'choices' }, ...choices));

  const toggle = (key, label) => el('label', { class: 'switch' },
    el('span', { text: label }),
    el('input', { type: 'checkbox', role: 'switch', checked: s[key], onchange: (e) => settings.set(key, e.target.checked) }));

  const voiceRow = (lang, key, label) => {
    const list = voicesFor(voices, lang);
    const current = pickVoice(voices, lang, s[key]);
    const sel = el('select', { 'aria-label': label, onchange: (e) => settings.set(key, e.target.value) },
      list.map((v) => el('option', { value: v.voiceURI, text: `${v.name} (${v.lang})`, selected: current && v.voiceURI === current.voiceURI })));
    const test = el('button', { class: 'btn', text: t('test'), onclick: () => onTest(lang) });
    if (!list.length) {
      return el('div', { class: 'field' }, el('span', { class: 'label', text: label }),
        el('p', { class: 'warn', text: t(lang === 'he' ? 'noHebrewVoice' : 'noEnglishVoice') }));
    }
    return el('div', { class: 'field' }, el('span', { class: 'label', text: label }), el('div', { class: 'row' }, sel, test));
  };

  const size = el('input', { type: 'range', min: MIN_SIZE, max: MAX_SIZE, step: 1, value: s.fontSize, 'aria-label': t('fontSize'),
    oninput: (e) => settings.set('fontSize', +e.target.value) });

  // Changing the app language redraws this panel in the new language.
  const redraw = () => openSettings(o);

  const body = el('div', { class: 'settings' },
    group(t('setUiLang'),
      radio('uiLang', 'he', 'עברית', redraw),
      radio('uiLang', 'en', 'English', redraw)),
    group(t('setTheme'),
      radio('theme', 'auto', t('themeAuto')),
      radio('theme', 'light', t('themeLight')),
      radio('theme', 'dark', t('themeDark'))),
    group(t('setMathLang'),
      radio('mathLang', 'auto', t('mathAuto')),
      radio('mathLang', 'he', t('langHe')),
      radio('mathLang', 'en', t('langEn'))),
    voiceRow('he', 'voiceHe', t('voiceHe')),
    voiceRow('en', 'voiceEn', t('voiceEn')),
    el('div', { class: 'field' }, el('span', { class: 'label', text: t('fontSize') }),
      el('div', { class: 'row size' }, el('span', { text: t('smallA'), class: 'small-a' }), size, el('span', { text: t('smallA'), class: 'big-a' }))),
    toggle('autoScroll', t('autoScroll')),
    toggle('autoStart', t('autoStart')),
    el('details', { class: 'help' }, el('summary', { text: t('keysTitle') }),
      el('ul', {}, ...t('keys').map((k) => el('li', { text: k })))),
    androidRow(),
  );
  openSheet(t('settings'), body);
}

/** On Android in the browser: where to get the app. Inside the app: its version. */
function androidRow() {
  if (isNative) return el('p', { class: 'note', text: t('appVersion', nativeVersion()) });
  if (!/Android/i.test(navigator.userAgent)) return null;
  return el('div', { class: 'field' },
    el('span', { class: 'label', text: t('androidApp') }),
    el('p', { class: 'note', text: t('androidAppNote') }),
    el('a', { class: 'btn primary', href: APK_URL, download: 'message-reader.apk', text: t('androidAppGet') }));
}
