// The person's preferences, kept on this device.

const KEY = 'reader.settings.v1';

export const DEFAULTS = {
  rate: 1,
  mathLang: 'auto', // 'auto' | 'he' | 'en'
  voiceHe: '',
  voiceEn: '',
  fontSize: 19,
  autoScroll: true,
  autoStart: false,
  theme: 'auto', // 'auto' | 'light' | 'dark'
  uiLang: 'he', // 'he' | 'en'
  dockPinned: false,
};

let state = { ...DEFAULTS };
try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* private mode */ }

const listeners = new Set();

export const settings = {
  get: (k) => state[k],
  all: () => ({ ...state }),
  set(k, v) {
    if (state[k] === v) return;
    state[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    for (const f of listeners) f(k, v);
  },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
};
