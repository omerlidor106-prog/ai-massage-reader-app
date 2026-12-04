// The history panel: saved messages, open one, delete one, or delete everything.

import { history } from '../store/history.js';
import { openSheet, closeSheet, el } from './sheet.js';
import { confirmDialog, toast } from './dialog.js';

const fmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm4 2v8h2v-8h-2Zm4 0v8h2v-8h-2Z"/></svg>';

/**
 * @param {object} o
 * @param {(rec) => void} o.onOpen        open a saved message
 * @param {(id|null) => void} o.onDeleted called after deleting (null = everything)
 */
export function openHistory({ onOpen, onDeleted }) {
  const list = el('div', { class: 'hist-list', role: 'list' });
  const clearBtn = el('button', { class: 'btn danger wide', text: 'מחק את כל ההיסטוריה' });
  const wrap = el('div', { class: 'hist' }, el('p', { class: 'note', text: 'ההודעות נשמרות רק במכשיר הזה. שום דבר לא נשלח לאינטרנט.' }), list, clearBtn);

  async function draw() {
    const items = await history.list();
    list.textContent = '';
    clearBtn.hidden = items.length === 0;
    if (!items.length) {
      list.append(el('p', { class: 'empty-note', text: 'עדיין אין הודעות שמורות. כל הודעה שתדביק תישמר כאן.' }));
      return;
    }
    for (const rec of items) {
      const del = el('button', { class: 'icon-btn del', 'aria-label': 'מחק את "' + rec.title + '"', title: 'מחק' });
      del.innerHTML = TRASH;
      del.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: 'למחוק את ההודעה?', body: rec.title, ok: 'מחק', danger: true });
        if (!ok) return;
        await history.remove(rec.id);
        onDeleted(rec.id);
        toast('ההודעה נמחקה');
        draw();
      });
      const open = el('button', { class: 'hist-open' },
        el('span', { class: 'hist-title', text: rec.title || 'ללא כותרת' }),
        el('span', { class: 'hist-meta', text: fmt.format(rec.updatedAt) + (rec.pos > 0 ? ' · נעצר באמצע' : '') }));
      open.addEventListener('click', () => { closeSheet(); onOpen(rec); });
      list.append(el('div', { class: 'hist-item', role: 'listitem' }, open, del));
    }
  }

  clearBtn.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'למחוק את כל ההיסטוריה?', body: 'כל ההודעות השמורות יימחקו. אי אפשר לבטל את זה.', ok: 'מחק הכול', danger: true });
    if (!ok) return;
    await history.clear();
    onDeleted(null);
    toast('ההיסטוריה נמחקה');
    draw();
  });

  draw();
  openSheet('היסטוריה', wrap);
}
