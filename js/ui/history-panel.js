// The history panel: saved messages, open one, delete one, or delete everything.

import { history } from '../store/history.js';
import { openSheet, closeSheet, el } from './sheet.js';
import { confirmDialog, toast } from './dialog.js';
import { t } from '../i18n/i18n.js';

const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm4 2v8h2v-8h-2Zm4 0v8h2v-8h-2Z"/></svg>';

/**
 * @param {object} o
 * @param {(rec) => void} o.onOpen        open a saved message
 * @param {(id|null) => void} o.onDeleted called after deleting (null = everything)
 */
export function openHistory({ onOpen, onDeleted }) {
  const fmt = new Intl.DateTimeFormat(t('dateLocale'), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const list = el('div', { class: 'hist-list', role: 'list' });
  const clearBtn = el('button', { class: 'btn danger wide', text: t('histClearAll') });
  const wrap = el('div', { class: 'hist' }, el('p', { class: 'note', text: t('histNote') }), list, clearBtn);

  async function draw() {
    const items = await history.list();
    list.textContent = '';
    clearBtn.hidden = items.length === 0;
    if (!items.length) {
      list.append(el('p', { class: 'empty-note', text: t('histEmpty') }));
      return;
    }
    for (const rec of items) {
      const del = el('button', { class: 'icon-btn del', 'aria-label': t('histDeleteLabel', rec.title), title: t('histDelete') });
      del.innerHTML = TRASH;
      del.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('histDeleteQ'), body: rec.title, ok: t('histDelete'), danger: true });
        if (!ok) return;
        await history.remove(rec.id);
        onDeleted(rec.id);
        toast(t('histDeleted'));
        draw();
      });
      const open = el('button', { class: 'hist-open' },
        el('span', { class: 'hist-title', text: rec.title || t('untitled') }),
        el('span', { class: 'hist-meta', text: fmt.format(rec.updatedAt) + (rec.pos > 0 ? ' · ' + t('stoppedMid') : '') }));
      open.addEventListener('click', () => { closeSheet(); onOpen(rec); });
      list.append(el('div', { class: 'hist-item', role: 'listitem' }, open, del));
    }
  }

  clearBtn.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: t('histClearQ'), body: t('histClearBody'), ok: t('histClearOk'), danger: true });
    if (!ok) return;
    await history.clear();
    onDeleted(null);
    toast(t('histCleared'));
    draw();
  });

  draw();
  openSheet(t('history'), wrap);
}
