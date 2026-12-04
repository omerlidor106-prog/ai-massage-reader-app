// Things that only matter inside the Android app: the back button, text shared from
// another app while this one is open, a voice sample, and asking the person to install
// a newer app when this page needs it.

import { isNative, bridge, nativeVersion, NEED_VERSION, APK_URL } from './bridge.js';
import { confirmDialog } from '../ui/dialog.js';
import { t } from '../i18n/i18n.js';

/**
 * @param {object} o
 * @param {(text: string) => void} o.onShare  text shared from another app
 * @param {() => boolean} o.onBack            handle the back button; false = leave the app
 */
export function initAndroidShell({ onShare, onBack }) {
  if (!isNative) return;
  // A fresh page: anything still being read belongs to the page before it.
  bridge.stop();
  globalThis.__onBack = () => !!onBack();
  globalThis.__receiveShare = (text) => { if (text) onShare(text); };
  if (nativeVersion() < NEED_VERSION) {
    setTimeout(async () => {
      const ok = await confirmDialog({ title: t('updateTitle'), body: t('updateBody'), ok: t('updateOk'), cancel: t('later') });
      if (ok) location.href = APK_URL; // the app opens it in the browser, which downloads it
    }, 1500);
  }
}

/** Say a short sample with the device's voice (settings → "Try"). */
export function speakSample(text, lang, voice, rate) {
  bridge.speak(JSON.stringify([{ lang, voice, text, s: 0 }]), -1, 0, 0, rate);
}
