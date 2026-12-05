// Checks the page's side of the Android app, in a headless phone-sized browser.
// A fake window.AndroidReader plays the installed app: it records what the page asks
// for and "speaks" by sending back start/word/state/end reports, like ReaderService.
// Run: node tests/android-bridge.cjs   (needs Playwright with Chromium)

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const FAKE_APP = (version) => `
window.__calls = [];
let timer = null;
const emit = (n, d) => window.__androidReader && window.__androidReader.emit(n, JSON.stringify(d));
window.AndroidReader = {
  _q: 0,
  version: () => ${version},
  ready: () => true,
  voices: () => JSON.stringify([
    { name: 'he-il-x-heb-local', lang: 'he-IL', local: true, quality: 400 },
    { name: 'en-us-x-sfg-local', lang: 'en-US', local: true, quality: 400 }]),
  speak(json, q, idx, off, rate) {
    const parts = JSON.parse(json);
    window.__calls.push({ fn: 'speak', parts, q, idx, off, rate });
    clearTimeout(timer);
    this._q = q;
    let k = idx, o = off, i = 0;
    const words = () => [...parts[k].text.slice(o).matchAll(/\\S+/g)].map((m) => m.index + o);
    let w = words();
    const step = () => {
      if (i < w.length) { emit('word', { q, idx: k, char: w[i++] }); timer = setTimeout(step, 40); }
      else if (k < parts.length - 1) { k++; o = 0; i = 0; w = words(); emit('start', { q, idx: k, offset: 0 }); timer = setTimeout(step, 40); }
      else { emit('state', { q, idx: k, char: 0, playing: false }); emit('end', { q, idx: k, char: 0 }); }
    };
    setTimeout(() => { emit('state', { q, idx, char: off, playing: true }); emit('start', { q, idx, offset: off }); timer = setTimeout(step, 40); }, 0);
  },
  pause() { window.__calls.push({ fn: 'pause' }); clearTimeout(timer); emit('state', { q: this._q, playing: false }); },
  resume() {},
  stop() { window.__calls.push({ fn: 'stop' }); clearTimeout(timer); },
  setRate(r) { window.__calls.push({ fn: 'setRate', r }); },
  setTitle(t) { window.__calls.push({ fn: 'setTitle', t }); },
  clipboard: () => JSON.stringify({ html: window.__clipHtml || '', text: 'x' }),
  keepScreenOn(on) { window.__calls.push({ fn: 'keepScreenOn', on }); },
  setBars(c, d) { window.__calls.push({ fn: 'setBars', c, d }); },
};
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
  const errors = [];
  const open = async (version) => {
    const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(FAKE_APP(version));
    await page.goto(base);
    return page;
  };
  const calls = (page, fn) => page.evaluate((fn) => window.__calls.filter((c) => c.fn === fn), fn);

  const page = await open(1);
  await page.evaluate((h) => { window.__clipHtml = h; }, fs.readFileSync(path.join(__dirname, 'fixtures/gemini-sample.html'), 'utf8'));
  await page.waitForTimeout(300);
  assert.equal((await calls(page, 'stop')).length, 1, 'a fresh page clears anything the app was still reading');
  assert.ok((await calls(page, 'setBars')).length >= 1, 'the phone bars follow the light/dark look');

  // Paste button reads the clipboard through the app; ▶ starts reading in the app.
  await page.click('#btnPaste');
  await page.waitForTimeout(700);
  assert.equal((await calls(page, 'speak')).length, 0, 'pasting alone does not start reading');
  await page.click('#btnPlay');
  await page.waitForTimeout(500);
  const first = (await calls(page, 'speak'))[0];
  assert.ok(first, 'the page hands the message to the app to read');
  assert.equal(await page.$$eval('#doc .mb', (l) => l.length), 4, 'formulas from the clipboard are shown');
  assert.ok(first.parts.length > 20 && first.idx === 0 && first.off === 0, 'the whole message is sent, from the start');
  assert.ok(first.parts.some((p) => /חלקי/.test(p.text)), 'formulas are sent as words');
  assert.ok(first.parts.every((p) => p.voice), 'each part says which device voice to use');
  assert.ok(await page.$('#doc .cs'), 'the reports from the app move the highlight');
  assert.ok((await calls(page, 'setTitle'))[0].t, 'the notification gets the message title');
  assert.deepEqual((await calls(page, 'keepScreenOn')).map((c) => c.on).slice(0, 1), [true], 'the screen stays on while reading');

  // Tapping a word: the app is told to start exactly there.
  const words = await page.$$('#doc .w');
  await words[60].click();
  await page.waitForTimeout(150);
  const tap = (await calls(page, 'speak')).pop();
  assert.ok(tap.parts[tap.idx].text.slice(tap.off).startsWith(await words[60].textContent()), 'tapping a word starts the app there');
  assert.equal(await words[60].evaluate((e) => e.classList.contains('cw')), true, 'the tapped word is marked');

  // Speed change goes to the app.
  await page.tap('#dockHandle');
  await page.click('#faster');
  assert.equal((await calls(page, 'setRate')).pop().r, 1.1, 'speed changes are passed on at once');

  // Pause pressed in the notification: the page shows it.
  await page.evaluate((q) => window.__androidReader.emit('state', JSON.stringify({ q, playing: false })), tap.q);
  assert.equal(await page.$eval('#btnPlay', (b) => b.classList.contains('on')), false, 'a pause from the notification shows in the app');

  // Next sentence pressed in the notification: the highlight follows.
  const before = await page.$eval('#doc .cs', (e) => e.dataset.t);
  await page.evaluate((q) => window.__androidReader.emit('start', JSON.stringify({ q, idx: 30, offset: 0 })), tap.q);
  assert.notEqual(await page.$eval('#doc .cs', (e) => e.dataset.t), before, 'a jump made in the notification moves the highlight');

  // Back button: closes an open panel first, otherwise leaves the app.
  await page.click('#btnSettings');
  await page.waitForTimeout(250);
  assert.ok(await page.textContent('#sheetBody').then((s) => s.includes('1')), 'settings show the installed app version');
  assert.ok((await page.$$eval('#sheetBody select option', (o) => o.map((x) => x.value))).includes('he-il-x-heb-local'), 'device voices are listed');
  assert.equal(await page.evaluate(() => window.__onBack()), true, 'back closes the panel');
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.__onBack()), false, 'back with nothing open leaves the app (and it keeps reading)');

  // Text shared from another app while open.
  await page.evaluate(() => window.__receiveShare('Hello from another app, shared to the reader.'));
  await page.waitForTimeout(300);
  assert.match(await page.textContent('#doc'), /Hello from another app/, 'shared text opens and is read');

  // An older installed app: the page asks to install the new one.
  const old = await open(0);
  await old.waitForTimeout(1900);
  assert.equal(await old.$eval('#dlg', (d) => d.open), true, 'an outdated app is asked to update');
  assert.equal(await old.textContent('#dlgOk'), 'הורד', 'with a download button');

  assert.deepEqual(errors, [], 'no script errors');
  console.log('android bridge test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
