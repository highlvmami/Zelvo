import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, type BrowserWindow, type WebContents } from 'electron';
import { settings } from './settings-service';
import { customDir, IMAGE_EXT, VIDEO_EXT } from './backgrounds';
import { hostOf } from '../shared/url';
import type { SettingsValues } from '../shared/settings';

// ---- B7: forced dark mode -----------------------------------------------------

const DARK_CSS = `
html { filter: invert(0.92) hue-rotate(180deg) !important; background: #fff !important; }
img, video, picture, canvas, iframe, svg image, embed, object, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }
`;
const darkKeys = new WeakMap<WebContents, string>();

export function isDarkExcluded(url: string): boolean {
  const host = hostOf(url);
  if (!host) return true;
  const list = settings.get<string>('appearance.forceDarkExclude').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return list.some(d => host === d || host.endsWith('.' + d));
}

export async function applyForcedDark(wc: WebContents): Promise<void> {
  const url = wc.getURL();
  const want = settings.get<boolean>('appearance.forceDark') && /^https?:|^file:/.test(url) && !isDarkExcluded(url);
  const key = darkKeys.get(wc);
  if (want && !key) {
    try {
      // Pages that already ship a dark theme for the current scheme are left alone.
      const alreadyDark = await wc.executeJavaScript(
        `(() => { const c = getComputedStyle(document.body || document.documentElement).backgroundColor.match(/\\d+/g); if (!c) return false; const [r,g,b] = c.map(Number); return (r*299+g*587+b*114)/1000 < 100; })()`,
        true,
      );
      if (alreadyDark) return;
      darkKeys.set(wc, await wc.insertCSS(DARK_CSS, { cssOrigin: 'user' }));
    } catch {
      /* page went away */
    }
  } else if (!want && key) {
    darkKeys.delete(wc);
    wc.removeInsertedCSS(key).catch(() => {});
  }
}

export function resetForcedDark(wc: WebContents): void {
  darkKeys.delete(wc);
}

// ---- B8: theme export / import ------------------------------------------------

const THEME_PREFIXES = ['appearance.', 'background.', 'newtab.'];
/** Left out of a shared file: these name sites, or only make sense on this computer. */
const THEME_PRIVATE = new Set(['newtab.frequentHidden', 'newtab.page', 'newtab.greeting', 'appearance.forceDarkExclude', 'background.colorsBefore']);
const inTheme = (k: string) => THEME_PREFIXES.some(p => k.startsWith(p)) && !THEME_PRIVATE.has(k);

export async function exportTheme(win: BrowserWindow): Promise<boolean> {
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), 'zelvo-theme.zelvotheme'),
    filters: [{ name: 'Zelvo theme', extensions: ['zelvotheme'] }],
  });
  if (r.canceled || !r.filePath) return false;
  const all = settings.all();
  const values: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(all)) if (inTheme(k)) values[k] = v;
  let image: { name: string; data: string } | undefined;
  const custom = String(all['background.custom'] || '');
  if (all['background.source'] === 'custom' && custom) {
    const file = path.join(customDir(), path.basename(custom));
    // Embed the picture/video so the theme works on another computer (size-limited).
    if (fs.existsSync(file) && fs.statSync(file).size < 40 * 1024 * 1024) image = { name: path.basename(custom), data: fs.readFileSync(file).toString('base64') };
  }
  fs.writeFileSync(r.filePath, JSON.stringify({ format: 'zelvo-theme', version: 1, values, image }, null, 1));
  return true;
}

export async function importTheme(win: BrowserWindow): Promise<boolean> {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Zelvo theme', extensions: ['zelvotheme', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return false;
  try {
    const data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (data?.format !== 'zelvo-theme' || typeof data.values !== 'object') return false;
    if (data.image?.name && data.image?.data) {
      const ext = path.extname(String(data.image.name)).toLowerCase();
      if ([...IMAGE_EXT, ...VIDEO_EXT].includes(ext)) {
        fs.mkdirSync(customDir(), { recursive: true });
        const name = 'theme-' + Date.now() + ext;
        fs.writeFileSync(path.join(customDir(), name), Buffer.from(String(data.image.data), 'base64'));
        data.values['background.custom'] = name;
      }
    }
    const values = Object.fromEntries(Object.entries(data.values as Record<string, unknown>).filter(([k]) => inTheme(k))) as SettingsValues;
    // K16: someone else's CSS can hide or imitate parts of the interface, so it needs a yes.
    if (values['appearance.customCssOn'] === true && String(values['appearance.customCss'] || '').trim()) {
      const tr = settings.get('general.language') === 'tr';
      const a = await dialog.showMessageBox(win, { type: 'question', buttons: tr ? ['CSS olmadan al', "CSS'i de al"] : ['Without the CSS', 'With the CSS'], defaultId: 0, cancelId: 0,
        message: tr ? 'Bu tema kendi CSS kodunu içeriyor' : 'This theme has its own CSS',
        detail: tr ? 'CSS arayüzün parçalarını gizleyebilir ya da değiştirebilir. Yalnızca güvendiğin birinden geldiyse al.' : 'CSS can hide or change parts of the interface. Take it only from someone you trust.' });
      if (a.response !== 1) {
        delete values['appearance.customCssOn'];
        delete values['appearance.customCss'];
      }
    } else {
      delete values['appearance.customCssOn'];
      delete values['appearance.customCss'];
    }
    settings.setMany(values);
    return true;
  } catch {
    return false;
  }
}
