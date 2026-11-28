import { i18n } from '../i18n.js';

function injectModal() {
  if (document.getElementById('globalConfirmModal')) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
  <div id="globalConfirmModal" class="vd-dialog" role="dialog" aria-modal="true" aria-labelledby="globalConfirmTitle" aria-describedby="globalConfirmMessage" style="display:none;">
    <div id="globalConfirmOverlay" class="vd-dialog-overlay"></div>
    <div id="globalConfirmContent" class="vd-dialog-card">
      <button type="button" id="globalConfirmClose" class="vd-dialog-close" aria-label="Close">×</button>
      <h3 id="globalConfirmTitle" class="vd-dialog-title"></h3>
      <div id="globalConfirmMessage" class="vd-dialog-message"></div>
      <input id="globalConfirmInput" class="vd-dialog-input" aria-labelledby="globalConfirmTitle" type="text" style="display:none;">
      <div class="vd-dialog-actions">
        <button type="button" id="globalConfirmCancel" class="vd-btn vd-btn--ghost"></button>
        <button type="button" id="globalConfirmOk" class="vd-btn vd-btn--primary"></button>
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
      cancel.style.display = options.hideCancel ? 'none' : '';
      const destructive = options.danger ?? /delete|remove|dzēst|izdzēst|noņemt/i.test(String(options.okText || ''));
      ok.classList.toggle('vd-btn--danger', Boolean(destructive));
      const tone = options.tone || (/error|kļūda|failed|neizdevās/i.test(String(options.title || '')) ? 'error'
        : /success|izdevās|veiksmīgi/i.test(String(options.title || '')) ? 'success' : '');
      modal.dataset.tone = tone;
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
  return showDialog({ title, message, okText: 'OK', hideCancel: true });
}
export function showPromptModal(message = '', options = {}) {
  return showDialog({ title: 'Input', ...options, message, showInput: true, prompt: true });
}
