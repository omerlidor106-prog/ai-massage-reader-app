// Saved messages, kept only on this device (in the browser's own database).
// record: { id, title, html, raw, text, createdAt, updatedAt, pos }
//   html/raw: what was pasted (formatted / plain); text: the cleaned text, used to spot repeats

const DB = 'message-reader';
const STORE = 'docs';
const MAX_ITEMS = 300;

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const s = req.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('updatedAt', 'updatedAt');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    Promise.resolve(fn(store)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const req2p = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

export const history = {
  async list() {
    try {
      const all = await tx('readonly', (s) => req2p(s.getAll()));
      return (all || []).sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (e) { return []; }
  },

  async get(id) {
    try { return await tx('readonly', (s) => req2p(s.get(id))); } catch (e) { return null; }
  },

  /** Save a new message, or refresh the existing record when the same text is pasted again. */
  async add({ title, html, raw, text }) {
    const items = await this.list();
    const same = items.find((x) => x.text === text);
    const now = Date.now();
    if (same) {
      same.updatedAt = now;
      if (html && !same.html) same.html = html;
      await this.put(same);
      return same;
    }
    const rec = { id: now.toString(36) + Math.random().toString(36).slice(2, 7), title, html, raw, text, createdAt: now, updatedAt: now, pos: 0 };
    await this.put(rec);
    if (items.length >= MAX_ITEMS) for (const old of items.slice(MAX_ITEMS - 1)) await this.remove(old.id);
    return rec;
  },

  async put(rec) {
    try { await tx('readwrite', (s) => req2p(s.put(rec))); } catch (e) { /* storage blocked */ }
  },

  async update(id, patch) {
    const rec = await this.get(id);
    if (rec) await this.put({ ...rec, ...patch });
  },

  async remove(id) {
    try { await tx('readwrite', (s) => req2p(s.delete(id))); } catch (e) { /* ignore */ }
  },

  async clear() {
    try { await tx('readwrite', (s) => req2p(s.clear())); } catch (e) { /* ignore */ }
  },
};
