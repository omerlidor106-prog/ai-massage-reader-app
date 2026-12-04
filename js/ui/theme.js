// Light, dark, or following the device. The colours themselves are in css/app.css.

import { settings } from '../store/settings.js';

const BAR = { light: '#ffffff', dark: '#14171c' };

export function applyTheme() {
  const v = settings.get('theme');
  const root = document.documentElement;
  if (v === 'light' || v === 'dark') root.dataset.theme = v;
  else delete root.dataset.theme;
  // The colour of the phone's status bar above the app.
  for (const m of document.querySelectorAll('meta[name=theme-color]')) {
    m.content = BAR[v] || ((m.media || '').includes('dark') ? BAR.dark : BAR.light);
  }
}
