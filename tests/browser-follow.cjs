// Scrolling away while it reads: the screen stays where the person put it, the two marks
// (on screen / reading now) show both places, and "back to the reading" returns the
// screen without disturbing the reading.
// Run: node tests/browser-follow.cjs   (needs Playwright with Chromium)

const assert = require('assert/strict');
const { chromium, devices } = require('playwright');
const { FAKE_SPEECH, startServer } = require('./browser-helpers.cjs');

const TEXT = Array.from({ length: 40 }, (_, i) =>
  `פסקה מספר ${i + 1}. זה משפט ארוך שנועד למלא את המסך בהרבה שורות של טקסט לבדיקה. ועוד משפט קצר.`).join('\n\n');

(async () => {
  const { server, base } = startServer();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(FAKE_SPEECH);
  await page.goto(base);

  await page.evaluate((t) => {
    const dt = new DataTransfer(); dt.setData('text/plain', t);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, TEXT);
  await page.waitForTimeout(400);
  await page.tap('#btnPlay');
  await page.tap('#dockGrip');
  await page.waitForTimeout(600);

  const state = () => page.evaluate(() => {
    const c = getComputedStyle(document.getElementById('controls'));
    const cs = document.querySelector('#doc .cs');
    const r = cs.getBoundingClientRect();
    return {
      y: scrollY, spoken: window.__spoken.length,
      button: !document.getElementById('backToReading').hidden,
      up: document.getElementById('backToReading').classList.contains('up'),
      readingInView: r.bottom > 0 && r.top < innerHeight,
      p: +c.getPropertyValue('--p'), v0: +c.getPropertyValue('--v0'), v1: +c.getPropertyValue('--v1'),
      word: document.querySelector('#doc .cs').dataset.t,
    };
  });
  // A scroll by the person (the wheel tells the app it is not its own scroll).
  const scrollTo = (y) => page.evaluate((y) => { dispatchEvent(new WheelEvent('wheel')); window.scrollTo(0, y); }, y);

  let s = await state();
  assert.equal(s.button, false, 'no "back" button while the screen follows the reading');
  assert.ok(s.p >= s.v0 && s.p <= s.v1, `the reading mark sits inside the on-screen stretch (${s.p} in ${s.v0}–${s.v1})`);

  // Scroll far down: the screen stays there, the reading goes on.
  await scrollTo(99999);
  const yAway = (await state()).y;
  await page.waitForTimeout(5500); // longer than the old 4-second take-back
  s = await state();
  assert.equal(s.y, yAway, 'the screen stays where the person scrolled');
  assert.equal(s.readingInView, false, 'the reading is off screen');
  assert.ok(s.button && s.up, 'the "back to the reading" button shows, pointing up');
  assert.ok(s.v0 > s.p, 'the on-screen stretch is past the reading mark');

  // Back to the reading: the screen returns, the reading is not restarted.
  // A jump in the reading always stops the voice first: count those stops.
  await page.evaluate(() => {
    window.__cancels = 0;
    const c = speechSynthesis.cancel.bind(speechSynthesis);
    speechSynthesis.cancel = () => { window.__cancels++; c(); };
  });
  await page.tap('#backToReading');
  await page.waitForTimeout(1200);
  s = await state();
  assert.ok(s.readingInView, 'the screen is back at the reading');
  assert.equal(s.button, false, 'the button goes away');
  assert.ok(await page.evaluate(() => document.querySelector('.ctl.play').classList.contains('on')), 'still reading');
  assert.equal(await page.evaluate(() => window.__cancels), 0, 'the reading was not interrupted');

  // A tap on the yellow knob of the big bar does the same.
  await scrollTo(99999);
  await page.waitForTimeout(400);
  await page.tap('#dockHandle');
  await page.waitForTimeout(400);
  const knob = await page.evaluate(() => {
    const bar = document.getElementById('prog');
    const r = bar.getBoundingClientRect();
    const f = bar.value / 1000;
    return { x: r.right - 12 - f * (r.width - 24), y: r.top + r.height / 2, value: +bar.value };
  });
  const sentBefore = (await state()).word;
  await page.touchscreen.tap(knob.x, knob.y);
  await page.waitForTimeout(1200);
  s = await state();
  assert.ok(s.readingInView, 'tapping the yellow knob brings the screen back');
  assert.ok(+s.word >= +sentBefore && +s.word - +sentBefore < 40, 'and the reading carried on from where it was');
  assert.equal(await page.evaluate(() => window.__cancels), 0, 'without being interrupted');

  // Scrolled a little ahead: when the reading arrives there, the screen follows again.
  await page.tap('#dockGrip');
  await page.evaluate(() => {
    const all = document.querySelectorAll('#doc .cs');
    const r = all[all.length - 1].getBoundingClientRect(); // past the whole sentence being read
    const top = document.getElementById('top').getBoundingClientRect().bottom;
    dispatchEvent(new WheelEvent('wheel'));
    scrollBy(0, r.bottom - top + 2);
  });
  await page.waitForTimeout(300);
  assert.ok((await state()).button, 'just past the reading: the button shows');
  await page.waitForTimeout(4000);
  s = await state();
  assert.ok(s.readingInView && !s.button, 'the reading came into view, so the screen follows it again');

  assert.deepEqual(errors, [], 'no script errors');
  console.log('follow test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
