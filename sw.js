// Offline support: keeps a copy of the app on the device so it opens without internet.
// When you change any file, raise VERSION so devices pick up the new copy.

const VERSION = 'v11';
const CACHE = 'message-reader-' + VERSION;

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'js/main.js',
  'js/text/lang.js',
  'js/import/import.js',
  'js/import/sources.js',
  'js/import/html-to-doc.js',
  'js/import/markdown-to-doc.js',
  'js/import/inline-math.js',
  'js/math/latex-parser.js',
  'js/math/latex-speech.js',
  'js/math/speech-words.js',
  'js/reader/render.js',
  'js/reader/sentences.js',
  'js/reader/follow.js',
  'js/speech/voices.js',
  'js/speech/utterances.js',
  'js/speech/player.js',
  'js/speech/background.js',
  'js/android/bridge.js',
  'js/android/native-player.js',
  'js/android/shell.js',
  'js/store/settings.js',
  'js/store/history.js',
  'js/ui/controls.js',
  'js/ui/progress.js',
  'js/ui/dialog.js',
  'js/ui/sheet.js',
  'js/ui/history-panel.js',
  'js/ui/settings-panel.js',
  'js/ui/dock.js',
  'js/ui/theme.js',
  'js/ui/text-size.js',
  'js/ui/where.js',
  'js/i18n/i18n.js',
  'js/i18n/strings.js',
  'vendor/marked/marked.esm.js',
  'vendor/katex/katex.min.js',
  'vendor/katex/katex.min.css',
  "vendor/katex/fonts/KaTeX_AMS-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2",
  "vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2",
  "vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Main-Bold.woff2",
  "vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2",
  "vendor/katex/fonts/KaTeX_Main-Italic.woff2",
  "vendor/katex/fonts/KaTeX_Main-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2",
  "vendor/katex/fonts/KaTeX_Math-Italic.woff2",
  "vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2",
  "vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2",
  "vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Script-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Size1-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Size2-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Size3-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Size4-Regular.woff2",
  "vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2",
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('message-reader-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Serve from the device copy at once, and refresh that copy in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Downloads (the Android install file) go straight to the network, never the app page.
  if (url.pathname.endsWith('.apk')) return;
  // Only opening the app itself gets the saved app page.
  const isPage = req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const key = isPage ? './' : req;
    const cached = await cache.match(key, { ignoreSearch: isPage });
    const fresh = fetch(req).then((res) => {
      if (res.ok && !isPage) cache.put(req, res.clone());
      if (res.ok && isPage && !new URL(req.url).search) cache.put('./', res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
