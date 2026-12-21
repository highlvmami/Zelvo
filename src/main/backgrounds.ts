import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { app, dialog, type BrowserWindow } from 'electron';

export const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp', '.svg'];
export const VIDEO_EXT = ['.mp4', '.webm', '.ogv', '.m4v'];
const MEDIA_EXT = [...IMAGE_EXT, ...VIDEO_EXT];

export function builtinDir(): string {
  return path.join(app.getAppPath(), 'assets', 'backgrounds');
}

export function customDir(): string {
  return path.join(app.getPath('userData'), 'backgrounds');
}

export function listBuiltin(): { id: string; url: string }[] {
  try {
    return fs.readdirSync(builtinDir())
      .filter(f => IMAGE_EXT.includes(path.extname(f).toLowerCase()))
      .map(f => ({ id: path.basename(f, path.extname(f)), url: `zelvo://assets/backgrounds/${f}` }));
  } catch {
    return [];
  }
}

export function listCustom(): { id: string; url: string }[] {
  try {
    return fs.readdirSync(customDir())
      .filter(f => MEDIA_EXT.includes(path.extname(f).toLowerCase()))
      .map(f => ({ id: f, url: `zelvo://userbg/${encodeURIComponent(f)}` }));
  } catch {
    return [];
  }
}

export async function addCustom(win: BrowserWindow | null): Promise<string[]> {
  const opts = {
    properties: ['openFile', 'multiSelections'] as ('openFile' | 'multiSelections')[],
    filters: [{ name: 'Images / Videos', extensions: MEDIA_EXT.map(e => e.slice(1)) }],
  };
  const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (r.canceled) return [];
  fs.mkdirSync(customDir(), { recursive: true });
  const added: string[] = [];
  for (const src of r.filePaths) {
    const ext = path.extname(src).toLowerCase();
    if (!MEDIA_EXT.includes(ext)) continue;
    const name = crypto.randomBytes(6).toString('hex') + ext;
    fs.copyFileSync(src, path.join(customDir(), name));
    added.push(name);
  }
  return added;
}

export function removeCustom(id: string): void {
  const safe = path.basename(id);
  const p = path.join(customDir(), safe);
  if (fs.existsSync(p)) fs.rmSync(p);
}

/** B3: copies the pictures of one folder (not its subfolders) into the gallery, for the slideshow. */
export async function addFolder(win: BrowserWindow): Promise<string[]> {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return [];
  const images = MEDIA_EXT.filter(e => !/\.(mp4|webm|ogv|m4v)$/.test(e));
  const files = fs.readdirSync(r.filePaths[0]).filter(f => images.includes(path.extname(f).toLowerCase())).sort().slice(0, 60);
  fs.mkdirSync(customDir(), { recursive: true });
  const added: string[] = [];
  for (const f of files) {
    const name = crypto.randomBytes(6).toString('hex') + path.extname(f).toLowerCase();
    try {
      fs.copyFileSync(path.join(r.filePaths[0], f), path.join(customDir(), name));
      added.push(name);
    } catch {
      /* unreadable file: skip it */
    }
  }
  return added;
}
