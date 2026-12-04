// Interface language: Hebrew (right to left) or English (left to right).
// t('key') returns the text in the current language. Static page text is marked in
// index.html with data-i18n (inner HTML), data-i18n-label (aria-label + title)
// and data-i18n-ph (placeholder).

import { STRINGS } from './strings.js';
import { settings } from '../store/settings.js';

export const uiLang = () => (settings.get('uiLang') === 'en' ? 'en' : 'he');

export function t(key, ...args) {
  const v = STRINGS[uiLang()][key] ?? STRINGS.he[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

/** Apply the language to the page: direction, title and every marked element. */
export function applyLanguage() {
  const lang = uiLang();
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.title = t('appName');
  for (const el of document.querySelectorAll('[data-i18n]')) el.innerHTML = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) {
    const s = t(el.dataset.i18nLabel);
    el.setAttribute('aria-label', s);
    el.title = s;
  }
  for (const el of document.querySelectorAll('[data-i18n-ph]')) {
    el.dataset.ph = t(el.dataset.i18nPh);
    el.setAttribute('aria-label', t('pasteArea'));
  }
}
