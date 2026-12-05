# Message Reader — notes for Claude

A web app (installable PWA, no build step) that reads chatbot messages aloud in Hebrew and
English, shows formulas properly (KaTeX), highlights the current sentence (plus a bright mark
on the word the user tapped, until the next sentence), and lets the user change speed live,
tap any word to start there, and keep a history on the device. Interface in Hebrew or English,
light/dark/auto look, and it keeps reading in the background with the device's media controls.

The owner is not a programmer: explain changes in plain language, without jargon.

## How to work in this project
- Keep the code modular: one responsibility per file, a short comment at the top of each file.
  If a file grows past ~300–400 lines or mixes jobs, propose splitting it before adding more.
- No build step and no runtime dependencies beyond `vendor/` (KaTeX, marked). Plain ES modules.
- When you add, remove or rename a file the app loads, update the `FILES` list in `sw.js`
  and raise `VERSION` there (otherwise installed copies keep the old files).
- Tests: `npm test` (formula detection, formula speech, offline file list),
  `npm run test:browser` (full flow in a headless phone-sized browser with fake speech, plus
  `tests/browser-follow.cjs` for scrolling away while reading; shared setup in
  `tests/browser-helpers.cjs`) and
  `npm run test:android` (the page driving a fake Android app). Run all before saving.

## Map
- `js/import/` — getting text in: clipboard/share (`sources.js`), choosing HTML vs text
  (`import.js`), HTML → document (`html-to-doc.js`), Markdown → document (`markdown-to-doc.js`),
  finding formulas in plain text (`inline-math.js`).
- `js/math/` — LaTeX parser and formula-to-speech in Hebrew/English; all spoken words live in
  `speech-words.js`. Owner's rules: English text is never translated. Short labels (ext/in/net in W^{ext}, q_{in})
  are said as the English word but in the formula's own voice, from `LABELS` (spelled for
  the Hebrew voice): switching voices for one short word sounded robotic with a long gap
  (owner listened and rejected it). Longer \text{...} words go to the English voice, with no
  added pause inside the formula (`tight` parts). Math symbols and units: the formula's language.
- `js/reader/` — drawing the document and its tokens (`render.js`), sentences, highlighting/scroll.
- `js/speech/` — voices, spoken parts per language (`utterances.js`), playback engine (`player.js`),
  background playback + media notification/lock-screen buttons (`background.js`: a looping
  silent sound keeps the page alive; Media Session handles play/pause/prev/next/seek).
- `js/store/` — settings (localStorage) and history (IndexedDB), on the device only.
- `js/ui/` — controls (speed − / +), the tucked-away bottom dock with its handle (`dock.js`:
  tap/swipe-up/hover opens it; swipe-down, tapping the text, mouse leaving or 5 s idle while
  reading closes it; the pin keeps it open), progress bar with time left (`progress.js`),
  light/dark (`theme.js`), text size by slider / pinch / Ctrl+wheel (`text-size.js`),
  the on-screen (blue) and reading-now (yellow knob) marks plus the "back to the reading"
  button (`where.js`; a tap on the knob returns the screen without seeking), panels (history, settings), dialog/toast.
- `js/i18n/` — every interface text in Hebrew and English (`strings.js`), `t(key)` and
  `applyLanguage()` (`i18n.js`). Static page text is marked with `data-i18n*` in `index.html`.
  Never hard-code interface text in other files.
- Voice changes mid-sentence get an invisible comma in the spoken text (`utterances.js`) plus a
  short pause before the other voice starts (`langGap` in `player.js`; the same in `ReaderService`).
- `tools/clipboard-test.html` — diagnostic page showing what a chat app's Copy puts on the clipboard.

## Facts learned
- Gemini's Copy button (Android) puts both text/plain and text/html on the clipboard. The plain
  text drops standalone formulas; the HTML has them as `<code>` blocks containing LaTeX. Inline
  formulas appear as raw LaTeX with no `$` markers in both. So: always prefer the HTML.
- Gemini's Share button may send only a link, not the text.
- Chrome on Android always stops a web page's speech once the page is off screen (Chromium's
  TtsController "stop speaking when hidden" rule; no web workaround). So in Chrome on Android
  the app pauses cleanly when hidden and offers ▶ on return; the silent-audio media
  notification is used only on desktop. Screen-off reading on Android = the Android app below.

## The Android app (`android/`)
- A thin native shell: `MainActivity` shows the live site in a WebView (so web changes reach
  it by themselves, offline via the service worker), `ReaderService` speaks with Android's
  own TextToSpeech as a foreground media service (notification + lock screen, prev/play/next),
  `Bridge` is `window.AndroidReader` in the page. Plain Java 8 (no lambdas), no libraries.
- Page side: `js/android/` — `bridge.js` (detect app, reports, NEED_VERSION, APK_URL),
  `native-player.js` (same interface as `js/speech/player.js`: sends the whole message as
  spoken parts + start part/offset, follows start/word/state/end/sync reports), `shell.js`
  (back button, shared text, voice sample, "please update" dialog).
- Build: `npm run build:android` with PLATFORM_JAR (Maven Central
  org.robolectric:android-all:14-robolectric-10818077), KEYSTORE and KEYSTORE_PASS. Tools come
  from Ubuntu packages (aapt, dalvik-exchange, zipalign, apksigner); Google's SDK server is
  blocked in Claude's cloud. Output: `download/message-reader.apk` (commit it). People download it
  from raw.githubusercontent.com (APK_URL), NOT the site: the site's service worker would catch
  the link inside its scope (sw.js now also lets .apk and non-app navigations through).
- Signing key: private repo omerlidor106-prog/my-claude-repository-, folder
  `android-signing/message-reader/` (jks + password.txt). Never put it in this public repo.
- Changing the Java side: raise `Bridge.VERSION`, rebuild, commit the apk. If the page needs
  the new Java side, also raise `NEED_VERSION` in `js/android/bridge.js` — older apps then get
  an "update" dialog that downloads the new file. Tell the owner when an install is needed.
- Not testable here (no emulator): `tests/android-bridge.cjs` fakes the app to test the page side.
- The sentence marker uses the CSS Custom Highlight API (one continuous stroke, spaces
  included), with per-word classes as fallback (`follow.js`). `follow.js` also decides
  whether the screen follows: scrolling the reading off screen stops it; resume(), a word tap,
  prev/next, or the reading entering the view starts it again.
