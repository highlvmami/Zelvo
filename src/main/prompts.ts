import { app, BrowserWindow, type Session, type WebContents } from 'electron';
import { settings } from './settings-service';
import { escHtml } from './popup';

const tr = () => settings.get('general.language') === 'tr';
const hidden = () => !app.isPackaged && process.env.ZELVO_HIDDEN === '1';

/**
 * A small modal window of our own (sandboxed, no preload, no network). Resolves with the form's values,
 * with { pick } for a list button, or null when closed.
 */
function ask(wc: WebContents | undefined, title: string, body: string, height: number): Promise<Record<string, string> | null> {
  const parent = (wc && BrowserWindow.fromWebContents(wc)) || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows().find(w => !w.getParentWindow());
  const win = new BrowserWindow({ parent, modal: !!parent, width: 420, height, show: false, resizable: false, minimizable: false, maximizable: false, autoHideMenuBar: true, title,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'zelvo-prompt' } });
  win.setMenu(null);
  const page = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escHtml(title)}</title>
    <style>:root{color-scheme:light dark}body{font:13px Segoe UI,sans-serif;margin:16px}h1{font-size:15px;margin:0 0 6px}p{margin:0 0 10px;opacity:.75;word-break:break-word}
    input{display:block;width:100%;box-sizing:border-box;margin:0 0 8px;padding:7px 9px;font:inherit}.row{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
    button{font:inherit;padding:6px 14px}.item{display:block;width:100%;text-align:left;margin-bottom:6px}</style>
    <form><h1>${escHtml(title)}</h1>${body}</form>`;
  return new Promise(resolve => {
    let done = false;
    const finish = (v: Record<string, string> | null) => {
      if (done) return;
      done = true;
      resolve(v);
      if (!win.isDestroyed()) win.close();
    };
    win.on('closed', () => finish(null));
    win.webContents.on('before-input-event', (_e, i) => i.key === 'Escape' && finish(null));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page)).then(async () => {
      if (!hidden()) win.show();
      const v = await win.webContents.executeJavaScript(`new Promise(r => {
        const f = document.querySelector('form');
        f.addEventListener('submit', e => { e.preventDefault(); r(Object.fromEntries(new FormData(f))); });
        f.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) r({ pick: b.dataset.pick }); if (e.target.closest('[data-cancel]')) r(null); });
        const i = f.querySelector('input'); if (i) i.focus();
      })`);
      finish(v);
    }).catch(() => finish(null));
  });
}

/** E3: asks for one password, hidden. Resolves with the text or null. */
export async function askPassword(wc: WebContents | undefined, title: string, text: string): Promise<string | null> {
  const t = tr();
  const v = await ask(wc, title, `<p>${escHtml(text)}</p><input type="password" name="pw" autocomplete="off" /><div class="row"><button type="button" data-cancel>${t ? 'Vazgeç' : 'Cancel'}</button><button>${t ? 'Tamam' : 'OK'}</button></div>`, 190);
  return v && typeof v.pw === 'string' ? v.pw : null;
}

const waiting = new Map<string, Promise<Record<string, string> | null>>();

/** H1: sites and proxies that ask for a user name and password. */
export function initLogin(): void {
  app.on('login', (event, wc, details, auth, callback) => {
    event.preventDefault();
    const key = `${auth.isProxy}|${auth.host}:${auth.port}|${auth.realm}`;
    let p = waiting.get(key);
    if (!p) {
      const insecure = !auth.isProxy && /^http:/i.test(details.url);
      p = ask(wc ?? undefined, tr() ? 'Giriş gerekiyor' : 'Sign in', `<p>${escHtml(`${auth.host}:${auth.port}`)}${auth.isProxy ? (tr() ? ' (vekil sunucu)' : ' (proxy)') : ''}${auth.realm ? ' · ' + escHtml(auth.realm) : ''}</p>
        ${insecure ? `<p>⚠ ${tr() ? 'Bağlantı şifreli değil; şifre açık gönderilir.' : 'Not encrypted; the password is sent in the clear.'}</p>` : ''}
        <input name="user" placeholder="${tr() ? 'Kullanıcı adı' : 'User name'}" autocomplete="off"><input name="pass" type="password" placeholder="${tr() ? 'Şifre' : 'Password'}">
        <div class="row"><button type="button" data-cancel>${tr() ? 'Vazgeç' : 'Cancel'}</button><button type="submit">${tr() ? 'Giriş yap' : 'Sign in'}</button></div>`, insecure ? 290 : 250);
      waiting.set(key, p);
      void p.finally(() => waiting.delete(key));
    }
    void p.then(v => (v ? callback(v.user ?? '', v.pass ?? '') : callback()));
  });
}

async function choose(wc: WebContents | undefined, title: string, items: { id: string; name: string }[]): Promise<string> {
  let host = '';
  try {
    host = wc ? new URL(wc.getURL()).host : '';
  } catch {
    /* ignore */
  }
  const list = items.length
    ? items.slice(0, 30).map((d, i) => `<button type="button" class="item" data-pick="${i}">${escHtml(d.name)}</button>`).join('')
    : `<p>${tr() ? 'Uygun cihaz bulunamadı. Cihazı takıp yeniden dene.' : 'No matching device. Plug it in and try again.'}</p>`;
  const v = await ask(wc, title, `<p>${escHtml(host)}</p>${list}<div class="row"><button type="button" data-cancel>${tr() ? 'Vazgeç' : 'Cancel'}</button></div>`, Math.min(520, 190 + Math.max(1, items.length) * 34));
  return v?.pick ? items[Number(v.pick)].id : '';
}

const usbName = (d: { productName?: string; name?: string; vendorId: number; productId: number }) =>
  d.productName || d.name || `${d.vendorId.toString(16)}:${d.productId.toString(16)}`;

/** H6: a picker for sites that talk to USB, HID, serial or Bluetooth devices. Nothing is connected without a choice. */
export function watchDevices(ses: Session): void {
  const title = () => (tr() ? 'Cihaz seç' : 'Choose a device');
  ses.on('select-usb-device', (event, details, callback) => {
    event.preventDefault();
    void choose(undefined, title(), details.deviceList.map(d => ({ id: d.deviceId, name: usbName(d) }))).then(id => callback(id || undefined));
  });
  ses.on('select-hid-device', (event, details, callback) => {
    event.preventDefault();
    void choose(undefined, title(), details.deviceList.map(d => ({ id: d.deviceId, name: usbName(d) }))).then(id => callback(id || null));
  });
  ses.on('select-serial-port', (event, ports, wc, callback) => {
    event.preventDefault();
    void choose(wc, title(), ports.map(p => ({ id: p.portId, name: p.displayName || p.portName }))).then(callback);
  });
}

export function watchBluetooth(wc: WebContents): void {
  let found = new Map<string, string>();
  let answer: ((id: string) => void) | null = null;
  wc.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    for (const d of devices) found.set(d.deviceId, d.deviceName || d.deviceId);
    const first = !answer;
    answer = callback;
    if (!first) return;
    // The scan reports devices one by one; wait a little before showing the list.
    setTimeout(async () => {
      const id = await choose(wc, tr() ? 'Bluetooth cihazı seç' : 'Choose a Bluetooth device', [...found].map(([id, name]) => ({ id, name })));
      answer?.(id);
      answer = null;
      found = new Map();
    }, 3000);
  });
}
