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
  speak(u) { window.__spoken.push({ text: u.text, lang: u.lang, rate: u.rate }); this._q.push(u); this._run(); },
  _run() {
    if (this._cur || !this._q.length) return;
    const u = this._q.shift(); this._cur = u; this.speaking = true;
    const words = [...u.text.matchAll(/\\S+/g)]; let i = 0;
    const step = () => {
      if (this._cur !== u) return;
      if (i < words.length) { u.onboundary && u.onboundary({ name: 'word', charIndex: words[i].index }); i++; this._t = setTimeout(step, 120); }
      else { this._cur = null; this.speaking = false; u.onend && u.onend({}); this._run(); }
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

  const info = await page.evaluate(() => ({
    display: document.querySelectorAll('#doc .mb').length,
    inline: document.querySelectorAll('#doc .m:not(.d)').length,
    katexErrors: document.querySelectorAll('#doc .katex-error').length,
    spoken: window.__spoken.length,
    current: !!document.querySelector('#doc .cw'),
  }));
  assert.equal(info.display, 4, 'all 4 standalone formulas are shown');
  assert.ok(info.inline >= 20, 'formulas inside sentences are found');
  assert.equal(info.katexErrors, 0, 'every formula draws without errors');
  assert.ok(info.spoken > 0 && info.current, 'reading starts and a word is highlighted');

  const words = await page.$$('#doc .w');
  await words[60].click();
  await page.waitForTimeout(300);
  const tapped = await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text);
  assert.ok(tapped.startsWith(await words[60].textContent()), 'tapping a word reads from that word');

  await page.click('#faster');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__spoken[window.__spoken.length - 1].rate), 1.1, 'speed change applies at once');

  await page.click('#btnPlay');
  await page.click('#doc .mb .m');
  await page.waitForTimeout(300);
  assert.match(await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text), /חלקי/, 'a formula is read in words');

  await page.click('#btnPlay');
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
  await page.waitForTimeout(1500);
  const spoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
  assert.ok(spoken.includes('השתמשנו בשפה,') && spoken.includes('Python,'), 'a comma is added where the voice changes: ' + JSON.stringify(spoken));
  assert.equal(await page.evaluate(() => document.getElementById('doc').textContent.includes(',')), false, 'the comma is not shown on screen');

  // Progress bar: reaches the end, and dragging it jumps to that place.
  assert.equal(await page.textContent('#progPct'), '100%', 'progress reaches 100% at the end');
  await page.$eval('#prog', (el) => { el.value = 0; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);
  assert.equal(await page.textContent('#progPct'), '0%', 'dragging the bar moves the reading position');

  assert.deepEqual(errors, [], 'no script errors');
  console.log('browser smoke test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
