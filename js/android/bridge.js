// The link to the installed Android app, when the page runs inside it.
// The app (android/src/.../Bridge.java) gives the page window.AndroidReader, and sends
// reports back by calling window.__androidReader.emit(name, json).
// In a normal browser none of this exists and isNative is false.

export const bridge = globalThis.AndroidReader || null;
export const isNative = !!bridge;

/**
 * The oldest installed-app version this page works with. Raise it together with
 * Bridge.VERSION in the Android code, then rebuild the install file (android/build.sh):
 * people with an older app are then asked to install the new one.
 */
export const NEED_VERSION = 1;

// Served from GitHub directly (not the site), so the site's offline copy can't intercept it.
export const APK_URL = 'https://raw.githubusercontent.com/omerlidor106-prog/ai-message-reader-app/main/download/message-reader.apk';

export function nativeVersion() {
  try { return bridge ? bridge.version() : 0; } catch (e) { return 0; }
}

/** Call a method of the app if this installed version has it. */
export function call(name, ...args) {
  if (!bridge || typeof bridge[name] !== 'function') return undefined;
  try { return bridge[name](...args); } catch (e) { return undefined; }
}

const handlers = {};
if (isNative) {
  globalThis.__androidReader = {
    emit(name, json) {
      let data = null;
      try { data = JSON.parse(json); } catch (e) { /* not JSON */ }
      for (const f of handlers[name] || []) f(data);
    },
  };
}

/** Listen to a report from the app: start, word, state, end, sync, voices. */
export function onNative(name, f) {
  (handlers[name] = handlers[name] || []).push(f);
}
