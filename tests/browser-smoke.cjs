// End-to-end check in a real (headless) browser, phone-sized.
// Speech is replaced by a fake that "speaks" one word every few milliseconds,
// so the test can verify highlighting, tapping, speed changes and history.
// Run: node tests/browser-smoke.cjs   (needs Playwright with Chromium)

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const FAKE_SPEECH = `
window.__spoken = [];
window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.lang = ''; this.rate = 1; this.voice = null; } };
const fake = {
  speaking: false, paused: false, _q: [], _cur: null,
  getVoices() { return [{ name: 'Hebrew', lang: 'he-IL', voiceURI: 'he1', localService: true, default: true }, { name: 'English', lang: 'en-US', voiceURI: 'en1', localService: true }]; },
  addEventListener() {}, removeEventListener() {},
  speak(u) { window.__spoken.push({ text: u.text, lang: u.lang, rate: u.rate, t: performance.now() }); this._q.push(u); this._run(); },
  _run() {
    if (this._cur || !this._q.length) return;
    const u = this._q.shift(); this._cur = u; this.speaking = true;
    const words = [...u.text.matchAll(/\\S+/g)]; let i = 0;
    const step = () => {
      if (this._cur !== u) return;
      if (i < words.length) { u.onboundary && u.onboundary({ name: 'word', charIndex: words[i].index }); i++; this._t = setTimeout(step, 120); }
      else { (window.__ends = window.__ends || []).push({ text: u.text, t: performance.now() }); this._cur = null; this.speaking = false; u.onend && u.onend({}); this._run(); }
    };
    step();
  },
  cancel() { const u = this._cur; this._q = []; this._cur = null; this.speaking = false; clearTimeout(this._t); if (u && u.onerror) u.onerror({ error: 'interrupted' }); },
  pause() {}, resume() {},
};
Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
`;

(async () => {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(FAKE_SPEECH);
  await page.goto(base);

  const html = fs.readFileSync(path.join(__dirname, 'fixtures/gemini-sample.html'), 'utf8');
  await page.evaluate((h) => {
    const dt = new DataTransfer();
    dt.setData('text/html', h);
    dt.setData('text/plain', 'x');
    document.getElementById('pasteZone').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, html);
  await page.waitForTimeout(800);

  // Pasting shows the message and the buttons, but waits for ▶ before reading.
  const waiting = await page.evaluate(() => ({
    spoken: window.__spoken.length,
    dockOpen: document.getElementById('controls').classList.contains('open'),
  }));
  assert.equal(waiting.spoken, 0, 'reading does not start by itself after pasting');
  assert.equal(waiting.dockOpen, true, 'the playback buttons are open, ready for ▶');
  await page.tap('#btnPlay');
  await page.tap('#dockGrip');
  await page.waitForTimeout(800);

  const info = await page.evaluate(() => ({
    display: document.querySelectorAll('#doc .mb').length,
    inline: document.querySelectorAll('#doc .m:not(.d)').length,
    katexErrors: document.querySelectorAll('#doc .katex-error').length,
    spoken: window.__spoken.length,
    sentence: !!document.querySelector('#doc .cs'),
    bright: !!document.querySelector('#doc .cw'),
    dockOpen: document.getElementById('controls').classList.contains('open'),
    media: navigator.mediaSession && navigator.mediaSession.playbackState,
    mediaTitle: navigator.mediaSession && navigator.mediaSession.metadata && navigator.mediaSession.metadata.title,
  }));
  assert.equal(info.display, 4, 'all 4 standalone formulas are shown');
  assert.ok(info.inline >= 20, 'formulas inside sentences are found');
  assert.equal(info.katexErrors, 0, 'every formula draws without errors');
  assert.ok(info.spoken > 0 && info.sentence, 'reading starts and the sentence is highlighted');
  assert.equal(info.bright, false, 'no bright word mark while just reading along');
  assert.equal(info.dockOpen, false, 'the playback buttons start tucked away');
  assert.equal(info.media, 'playing', 'the device media controls show it is playing');
  assert.ok(info.mediaTitle, 'the media controls show the message title');

  // Opens the tucked-away playback buttons (tap on the handle).
  const openDock = async () => {
    if (!(await page.$('#controls.open'))) await page.tap('#dockHandle');
    await page.waitForSelector('#controls.open #btnPlay', { state: 'visible' });
  };

  const words = await page.$$('#doc .w');
  await words[60].click();
  await page.waitForTimeout(300);
  const tapped = await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text);
  assert.ok(tapped.startsWith(await words[60].textContent()), 'tapping a word reads from that word');
  assert.equal(await words[60].evaluate((e) => e.classList.contains('cw')), true, 'the tapped word gets the bright mark');
  assert.equal(await page.$$eval('#doc .cw', (l) => l.length), 1, 'only that word is marked brightly');

  await openDock();
  await page.click('#faster');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__spoken[window.__spoken.length - 1].rate), 1.1, 'speed change applies at once');

  await openDock();
  await page.click('#btnPlay');
  await page.click('#doc .mb .m');
  await page.waitForTimeout(300);
  assert.match(await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text), /חלקי/, 'a formula is read in words');

  await openDock();
  await page.click('#btnPlay');
  assert.equal(await page.evaluate(() => navigator.mediaSession.playbackState), 'paused', 'pausing shows in the media controls');
  await page.click('#btnHistory');
  await page.waitForTimeout(300);
  assert.equal((await page.$$('.hist-item')).length, 1, 'the message is saved in history');
  await page.click('.hist-item .del');
  await page.click('#dlgOk');
  await page.waitForTimeout(300);
  assert.equal((await page.$$('.hist-item')).length, 0, 'it can be deleted from inside the app');

  // Language switch inside a sentence: the part before the switch ends with an invisible comma.
  await page.click('#sheetClose');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__spoken = []; });
  const paste = (t) => page.evaluate((t) => {
    const dt = new DataTransfer(); dt.setData('text/plain', t);
    document.getElementById('pasteZone') && document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, t);
  await paste('השתמשנו בשפה Python כדי לחשב');
  await page.waitForTimeout(300);
  await page.click('#btnPlay');
  await page.waitForTimeout(1500);
  const spoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
  assert.ok(spoken.includes('השתמשנו בשפה,') && spoken.includes('Python,'), 'a comma is added where the voice changes: ' + JSON.stringify(spoken));
  assert.equal(await page.evaluate(() => document.getElementById('doc').textContent.includes(',')), false, 'the comma is not shown on screen');
  const gap = await page.evaluate(() => {
    const end = window.__ends.find((e) => e.text === 'השתמשנו בשפה,');
    const next = window.__spoken.find((e) => e.text === 'Python,');
    return next.t - end.t;
  });
  assert.ok(gap >= 150, 'a short pause before the other language starts: ' + Math.round(gap) + 'ms');

  // Progress bar: reaches the end, and dragging it jumps to that place.
  assert.equal(await page.textContent('#progPct'), '100%', 'progress reaches 100% at the end');
  await page.$eval('#prog', (el) => { el.value = 0; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);
  assert.equal(await page.textContent('#progPct'), '0%', 'dragging the bar moves the reading position');

  // Pin: the buttons stay open even when the text is tapped.
  await openDock();
  await page.click('#dockPin');
  await page.click('#doc .w');
  await page.waitForTimeout(300);
  assert.ok(await page.$('#controls.open.pinned'), 'a pinned bar stays open');
  await page.click('#dockPin');
  await page.click('#doc .w');
  await page.waitForTimeout(300);
  assert.equal(await page.$('#controls.open'), null, 'unpinned, it tucks away again');

  // Text size: Ctrl + wheel, and a two-finger pinch.
  const fsNow = () => page.evaluate(() => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--fs'), 10));
  const size0 = await fsNow();
  await page.evaluate(() => dispatchEvent(new WheelEvent('wheel', { deltaY: -180, ctrlKey: true, clientY: 300, cancelable: true })));
  assert.equal(await fsNow(), size0 + 3, 'Ctrl + wheel makes the text bigger');
  await page.evaluate(() => {
    const t = (id, x) => new Touch({ identifier: id, target: document.body, clientX: x, clientY: 300 });
    const fire = (type, a, b) => document.body.dispatchEvent(new TouchEvent(type, { touches: [a, b], bubbles: true, cancelable: true }));
    fire('touchstart', t(1, 100), t(2, 200));
    fire('touchmove', t(1, 120), t(2, 170)); // fingers move together: 100px → 50px
    document.body.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
  });
  assert.equal(await fsNow(), Math.max(14, Math.round((size0 + 3) / 2)), 'pinching fingers together makes the text smaller');

  // Settings: English interface and dark look.
  await page.click('#btnSettings');
  await page.click('input[name=uiLang][value=en]');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.documentElement.dir), 'ltr', 'English turns the layout left-to-right');
  assert.equal(await page.textContent('#btnPaste span'), 'Paste', 'the buttons are in English');
  assert.equal(await page.textContent('#sheetTitle'), 'Settings', 'the open panel redraws in English');
  await page.click('input[name=theme][value=dark]');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'dark look can be chosen');
  await page.reload();
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dir, document.title].join()), 'dark,ltr,Message Reader', 'the choices are remembered');

  assert.deepEqual(errors, [], 'no script errors');
  console.log('browser smoke test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
