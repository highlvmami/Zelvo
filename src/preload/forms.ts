import { ipcRenderer } from 'electron';

// E1: notices submitted logins and fills saved ones. Runs in the preload's own world; pages cannot call it.
const visible = (el: HTMLInputElement) => el.offsetParent !== null && !el.disabled && !el.readOnly;

function loginFields(scope: ParentNode): { user?: HTMLInputElement; pass?: HTMLInputElement } {
  const pass = [...scope.querySelectorAll<HTMLInputElement>('input[type=password]')].find(visible);
  if (!pass) return {};
  const user = [...(pass.form ?? document).querySelectorAll<HTMLInputElement>('input[autocomplete=username], input[type=email], input[type=text], input[type=tel], input:not([type])')]
    .filter(x => visible(x) && x.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
  return { user, pass };
}

let lastSent = '';
function report(): void {
  const { user, pass } = loginFields(document);
  if (!pass?.value) return;
  const key = (user?.value ?? '') + '\n' + pass.value;
  if (key === lastSent) return;
  lastSent = key;
  ipcRenderer.send('pw:seen', user?.value ?? '', pass.value);
}

function setValue(el: HTMLInputElement, v: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function watchForms(): void {
  addEventListener('submit', e => e.isTrusted && report(), true);
  addEventListener('keydown', e => e.isTrusted && e.key === 'Enter' && report(), true);
  addEventListener('click', e => {
    const b = (e.target as Element | null)?.closest?.('button, input[type=submit]');
    if (e.isTrusted && b && b.getAttribute('type') !== 'button') report();
  }, true);

  let done = false;
  let asked = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fill = async () => {
    if (done || asked > 5 || !loginFields(document).pass) return;
    asked++;
    const saved = (await ipcRenderer.invoke('pw:lookup')) as { u: string; p: string } | null;
    const { user, pass } = loginFields(document);
    if (!saved || !pass || pass.value) return;
    done = true;
    if (user && !user.value && saved.u) setValue(user, saved.u);
    setValue(pass, saved.p);
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void fill(), 300);
  };
  addEventListener('DOMContentLoaded', () => {
    later();
    // Login boxes that appear later (dialogs, single-page apps).
    new MutationObserver(() => !done && later()).observe(document.documentElement, { childList: true, subtree: true });
  });
}
