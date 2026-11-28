import { i18n } from '../i18n.js';

function injectModal() {
  if (document.getElementById('globalConfirmModal')) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
  <div id="globalConfirmModal" role="dialog" aria-modal="true" aria-labelledby="globalConfirmTitle" aria-describedby="globalConfirmMessage" style="display:none;position:fixed;inset:0;align-items:center;justify-content:center;z-index:9999;">
    <div id="globalConfirmOverlay" style="position:absolute;inset:0;background:rgba(0,0,0,0.45);backdrop-filter:blur(2px);"></div>
    <div id="globalConfirmContent" style="position:relative;z-index:10000;width:520px;max-width:calc(100% - 40px);background:var(--card-bg,#fff);border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:18px;box-shadow:0 12px 40px rgba(2,6,23,0.12);">
      <button type="button" id="globalConfirmClose" aria-label="Close" style="position:absolute;right:10px;top:8px;background:none;border:none;font-size:20px;cursor:pointer;">×</button>
      <h3 id="globalConfirmTitle" style="margin:0 0 6px 0;font-size:1.1rem;color:var(--primary,#0f766e);"></h3>
      <div id="globalConfirmMessage" style="color:var(--muted,#6b7280);margin-bottom:10px;font-size:0.95rem;white-space:pre-wrap;"></div>
      <input id="globalConfirmInput" aria-labelledby="globalConfirmTitle" type="text" style="display:none;width:100%;padding:10px;border:1px solid var(--border,#e5e7eb);border-radius:8px;margin-top:6px;box-sizing:border-box;" />
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button type="button" id="globalConfirmCancel" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border,#e5e7eb);background:var(--secondary,#f3f4f6);cursor:pointer;"></button>
        <button type="button" id="globalConfirmOk" style="padding:8px 12px;border-radius:8px;border:none;background:var(--primary,#0f766e);color:white;cursor:pointer;"></button>
      </div>
    </div>
  </div>`;
  document.body.appendChild(wrapper);
}

const ready = typeof document === 'undefined' ? Promise.resolve() : new Promise(resolve => {
  const init = () => { injectModal(); resolve(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
});
let dialogQueue = Promise.resolve();
function showDialog(options) {
  const display = async () => {
    await ready;
    return new Promise(resolve => {
      const modal = document.getElementById('globalConfirmModal');
      const input = document.getElementById('globalConfirmInput');
      const ok = document.getElementById('globalConfirmOk');
      const cancel = document.getElementById('globalConfirmCancel');
      const close = document.getElementById('globalConfirmClose');
      const overlay = document.getElementById('globalConfirmOverlay');
      const previousFocus = document.activeElement;
      document.getElementById('globalConfirmTitle').textContent = options.title;
      document.getElementById('globalConfirmMessage').textContent = options.message;
      input.style.display = options.showInput ? 'block' : 'none';
      input.value = options.defaultValue || '';
      input.placeholder = options.placeholder || '';
      ok.textContent = options.okText || i18n.t('confirm');
      cancel.textContent = options.cancelText || i18n.t('cancel');
      close.setAttribute('aria-label', i18n.t('close'));
      let finished = false;
      const finish = value => {
        if (finished) return;
        finished = true;
        modal.style.display = 'none';
        ok.removeEventListener('click', accept);
        cancel.removeEventListener('click', reject);
        close.removeEventListener('click', reject);
        overlay.removeEventListener('click', reject);
        document.removeEventListener('keydown', keydown, true);
        if (previousFocus?.isConnected) previousFocus.focus();
        resolve(value);
      };
      const accept = () => finish(options.showInput ? input.value : true);
      const reject = () => finish(options.prompt ? null : false);
      const keydown = event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); reject(); }
        else if (event.key === 'Enter' && event.target === input) { event.preventDefault(); accept(); }
        else if (event.key === 'Tab') {
          const focusable = [...modal.querySelectorAll('button,input')].filter(el => el.getClientRects().length && !el.disabled);
          const first = focusable[0], last = focusable.at(-1);
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      };
      ok.addEventListener('click', accept); cancel.addEventListener('click', reject);
      close.addEventListener('click', reject); overlay.addEventListener('click', reject);
      document.addEventListener('keydown', keydown, true);
      modal.style.display = 'flex';
      (options.showInput ? input : ok).focus();
    });
  };
  const result = dialogQueue.then(display);
  dialogQueue = result.catch(() => {});
  return result;
}

export function showConfirmModal(options = {}, legacyTitle = 'Confirm') {
  if (typeof options === 'string') options = { message: options, title: legacyTitle };
  return showDialog({ title: 'Confirm', message: '', ...options });
}
export function showInfoModal(message = '', title = 'Info') {
  return showDialog({ title, message, okText: 'OK', cancelText: i18n.t('close') });
}
export function showPromptModal(message = '', options = {}) {
  return showDialog({ title: 'Input', ...options, message, showInput: true, prompt: true });
}
