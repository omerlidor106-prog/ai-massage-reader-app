// A small confirmation dialog (used before deleting) and a short status message ("toast").

import { t } from '../i18n/i18n.js';

const $ = (id) => document.getElementById(id);

export function confirmDialog({ title, body = '', ok = t('ok'), cancel = t('cancel'), danger = false }) {
  const dlg = $('dlg');
  $('dlgTitle').textContent = title;
  $('dlgBody').textContent = body;
  const okBtn = $('dlgOk');
  okBtn.textContent = ok;
  okBtn.classList.toggle('danger', danger);
  $('dlgCancel').textContent = cancel;
  return new Promise((resolve) => {
    const done = (v) => { dlg.close(); okBtn.onclick = null; $('dlgCancel').onclick = null; resolve(v); };
    okBtn.onclick = () => done(true);
    $('dlgCancel').onclick = () => done(false);
    dlg.oncancel = (e) => { e.preventDefault(); done(false); };
    dlg.showModal();
    $('dlgCancel').focus();
  });
}

let toastTimer = 0;
export function toast(msg, ms = 3200) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
