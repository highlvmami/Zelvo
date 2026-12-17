import { ipcMain, session, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { windows } from './window';
import { vault } from './vault';
import { settings } from './settings-service';
import { escHtml } from './popup';
import { PRIVATE_PARTITION } from './tabs';

// E1: offers to save a submitted login and fills saved ones.
interface Pending { host: string; user: string; pass: string }
let pending: Pending | null = null;

/** The tab's window, only for the top frame of a normal (not private) secure page. */
function sender(e: IpcMainEvent | IpcMainInvokeEvent): { host: string; ctx: (typeof windows)[number] } | null {
  const frame = e.senderFrame;
  if (!frame || frame !== e.sender.mainFrame || e.sender.session === session.fromPartition(PRIVATE_PARTITION)) return null;
  const ctx = windows.find(c => c.tabs.allContents().includes(e.sender));
  if (!ctx) return null;
  const u = new URL(frame.url);
  if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return null;
  return { host: u.hostname, ctx };
}

const never = (host: string) => settings.get<string>('passwords.never').split(/[,\s]+/).includes(host);

export function initPasswords(): void {
  ipcMain.handle('pw:lookup', e => {
    const s = sender(e);
    return s && settings.get<boolean>('passwords.autofill') ? vault.find(s.host) : null;
  });

  ipcMain.on('pw:seen', (e, user: unknown, pass: unknown) => {
    const s = sender(e);
    if (!s || !settings.get<boolean>('passwords.offerSave') || never(s.host)) return;
    if (typeof user !== 'string' || typeof pass !== 'string' || !pass || pass.length > 500 || user.length > 300) return;
    if (vault.has(s.host, user, pass)) return;
    pending = { host: s.host, user, pass };
    // Forget an unanswered password after a few minutes.
    const mine = pending;
    setTimeout(() => pending === mine && (pending = null), 5 * 60_000).unref();
    const tr = settings.get('general.language') === 'tr';
    const { popup, win, tabs } = s.ctx;
    const open = vault.state().unlocked;
    popup.show('save', `<div class="t">${tr ? 'Şifre kaydedilsin mi?' : 'Save this password?'}</div><div class="u">${escHtml(s.host)}${user ? ' · ' + escHtml(user) : ''}</div>
      <div class="row"><button data-a="save">${open ? (tr ? 'Kaydet' : 'Save') : (tr ? 'Kasayı aç ve kaydet' : 'Unlock vault and save')}</button><button data-a="never">${tr ? 'Bu sitede sorma' : 'Never here'}</button><button data-a="close">${tr ? 'Kapat' : 'Close'}</button></div>`,
    { x: win.getContentSize()[0] - 360, y: 90, width: 340, height: 92 }, action => {
      popup.hide('save');
      if (!pending) return;
      if (action === 'save') {
        if (vault.state().unlocked) {
          vault.remember(pending.host, pending.user, pending.pass);
          pending = null;
        } else tabs.openInternal('passwords'); // saved as soon as the vault opens
        return;
      }
      if (action === 'never') {
        const cur = settings.get<string>('passwords.never');
        settings.set('passwords.never', cur ? cur + ', ' + pending.host : pending.host);
      }
      pending = null;
    });
  });

  vault.on('change', () => {
    if (!pending || !vault.state().unlocked) return;
    const p = pending;
    pending = null;
    vault.remember(p.host, p.user, p.pass);
    const tr = settings.get('general.language') === 'tr';
    windows[windows.length - 1]?.win.webContents.send('ui:toast', tr ? `${p.host} şifresi kaydedildi.` : `Saved the password for ${p.host}.`);
  });
}
