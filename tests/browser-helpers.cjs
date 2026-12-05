// Shared by the browser tests: a tiny web server for the app folder, and a fake voice
// that "speaks" one word every 120 ms (so tests can follow the highlighting).

const http = require('http');
const fs = require('fs');
const path = require('path');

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

/** Serves the app folder; returns { server, base }. */
function startServer() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  const base = `http://localhost:${server.address().port}/`;
  return { server, base };
}

module.exports = { FAKE_SPEECH, startServer };
