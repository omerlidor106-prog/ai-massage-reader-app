# Message Reader — notes for Claude

A web app (installable PWA, no build step) that reads chatbot messages aloud in Hebrew and
English, shows formulas properly (KaTeX), highlights the current sentence and word, and lets
the user change speed live, tap any word to start there, and keep a history on the device.

The owner is not a programmer: explain changes in plain language, without jargon.

## How to work in this project
- Keep the code modular: one responsibility per file, a short comment at the top of each file.
  If a file grows past ~300–400 lines or mixes jobs, propose splitting it before adding more.
- No build step and no runtime dependencies beyond `vendor/` (KaTeX, marked). Plain ES modules.
- When you add, remove or rename a file the app loads, update the `FILES` list in `sw.js`
  and raise `VERSION` there (otherwise installed copies keep the old files).
- Tests: `npm test` (formula detection, formula speech, offline file list) and
  `npm run test:browser` (full flow in a headless phone-sized browser with fake speech).
  Run both before saving.

## Map
- `js/import/` — getting text in: clipboard/share (`sources.js`), choosing HTML vs text
  (`import.js`), HTML → document (`html-to-doc.js`), Markdown → document (`markdown-to-doc.js`),
  finding formulas in plain text (`inline-math.js`).
- `js/math/` — LaTeX parser and formula-to-speech in Hebrew/English; all spoken words live in
  `speech-words.js`.
- `js/reader/` — drawing the document and its tokens (`render.js`), sentences, highlighting/scroll.
- `js/speech/` — voices, spoken parts per language (`utterances.js`), playback engine (`player.js`).
- `js/store/` — settings (localStorage) and history (IndexedDB), on the device only.
- `js/ui/` — controls bar (speed − / +), progress bar with time left (`progress.js`), panels (history, settings), dialog/toast.
- Voice changes mid-sentence get an invisible comma in the spoken text (`utterances.js`) so the voices do not run together.
- `tools/clipboard-test.html` — diagnostic page showing what a chat app's Copy puts on the clipboard.

## Facts learned
- Gemini's Copy button (Android) puts both text/plain and text/html on the clipboard. The plain
  text drops standalone formulas; the HTML has them as `<code>` blocks containing LaTeX. Inline
  formulas appear as raw LaTeX with no `$` markers in both. So: always prefer the HTML.
- Gemini's Share button may send only a link, not the text.
