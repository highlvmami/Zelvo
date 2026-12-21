import { readData, sealIfNeeded } from './store';
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, type BrowserWindow } from 'electron';
import { settings } from './settings-service';

// H2: back up and restore the user's data as one file. Passwords for sites are never stored by Zelvo,
// and the lock screen hash (lock.json) is left out on purpose.
export const BACKUP_FILES: { file: string; tr: string; en: string; default: boolean }[] = [
  { file: 'settings.json', tr: 'Ayarlar', en: 'Settings', default: true },
  { file: 'bookmarks.json', tr: 'Yer imleri', en: 'Bookmarks', default: true },
  { file: 'tiles.json', tr: 'Yeni sekme kısayolları', en: 'New tab shortcuts', default: true },
  { file: 'badges.json', tr: 'Rozetler', en: 'Badges', default: true },
  { file: 'cards.json', tr: 'Bilgi kartları', en: 'Study cards', default: true },
  { file: 'cites.json', tr: 'Kaynakça', en: 'References', default: true },
  { file: 'themes.json', tr: 'Kayıtlı temalar', en: 'Saved themes', default: true },
  { file: 'todos.json', tr: 'Yapılacaklar', en: 'To-do list', default: true },
  { file: 'notes.json', tr: 'Notlar', en: 'Notes', default: true },
  { file: 'saved-sessions.json', tr: 'Kayıtlı oturumlar', en: 'Saved sessions', default: true },
  { file: 'permissions.json', tr: 'Site izinleri', en: 'Site permissions', default: true },
  { file: 'history.json', tr: 'Geçmiş', en: 'History', default: false },
  { file: 'stats.json', tr: 'İstatistikler', en: 'Statistics', default: false },
];

export async function exportBackup(win: BrowserWindow, files: string[], flushAll: () => void): Promise<boolean> {
  flushAll();
  const d = new Date();
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), `zelvo-yedek-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zelvobackup`),
    filters: [{ name: 'Zelvo backup', extensions: ['zelvobackup'] }],
  });
  if (r.canceled || !r.filePath) return false;
  const data: Record<string, unknown> = {};
  for (const f of BACKUP_FILES) {
    if (!files.includes(f.file)) continue;
    const p = path.join(app.getPath('userData'), f.file);
    try {
      if (fs.existsSync(p)) data[f.file] = readData(p).value;
    } catch {
      /* skip unreadable */
    }
  }
  fs.writeFileSync(r.filePath, JSON.stringify({ format: 'zelvo-backup', version: 1, app: app.getVersion(), createdAt: Date.now(), data }));
  return true;
}

/** Writes the files from a backup and restarts so every service loads them cleanly. */
export async function importBackup(win: BrowserWindow, beforeRestart: () => void): Promise<{ ok: boolean; files?: string[]; error?: string }> {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Zelvo backup', extensions: ['zelvobackup', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  let parsed: { format?: string; data?: Record<string, unknown> };
  try {
    parsed = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (parsed?.format !== 'zelvo-backup' || !parsed.data || typeof parsed.data !== 'object') return { ok: false, error: 'invalid' };
  const names = BACKUP_FILES.map(f => f.file).filter(f => f in parsed.data!);
  const tr = settings.get('general.language') === 'tr';
  const c = await dialog.showMessageBox(win, {
    type: 'question', buttons: tr ? ['Geri yükle ve yeniden başlat', 'Vazgeç'] : ['Restore and restart', 'Cancel'], defaultId: 0, cancelId: 1,
    message: tr ? 'Yedek geri yüklensin mi?' : 'Restore this backup?',
    detail: tr ? `Şunların yerini alacak: ${names.join(', ')}. Zelvo yeniden başlatılır.` : `This replaces: ${names.join(', ')}. Zelvo will restart.`,
  });
  if (c.response !== 0) return { ok: false };
  beforeRestart();
  for (const f of names) {
    const target = path.join(app.getPath('userData'), f);
    fs.writeFileSync(target + '.tmp', JSON.stringify(sealIfNeeded(parsed.data[f], f)));
    fs.renameSync(target + '.tmp', target);
  }
  app.relaunch();
  app.exit(0);
  return { ok: true, files: names };
}
