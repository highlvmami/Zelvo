import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, nativeImage, shell, type BrowserWindow, type WebContents } from 'electron';

// M1: draw on whatever the tab shows (PDF page, image, web page) and save the result as a PNG.
let shot = '';

export async function capture(wc: WebContents): Promise<boolean> {
  const img = await wc.capturePage(undefined, { stayHidden: true }).catch(e => (console.warn('capture failed', e), null));
  if (!img || img.isEmpty()) return false;
  shot = img.toDataURL();
  return true;
}

export const current = () => shot;

export async function save(win: BrowserWindow, dataUrl: string): Promise<boolean> {
  if (!dataUrl.startsWith('data:image/png;base64,')) return false;
  const img = nativeImage.createFromDataURL(dataUrl);
  if (img.isEmpty()) return false;
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('pictures'), `zelvo-not-${Date.now()}.png`),
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, img.toPNG());
  shell.showItemInFolder(r.filePath);
  return true;
}
