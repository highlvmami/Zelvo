import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { app, dialog, type BrowserWindow, type WebContents } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { matchPattern, parseManifest, type Manifest } from '../shared/extension';

// J3: scripts and styles that run only on the sites listed in their manifest. Each extension gets its own
// isolated world: no Node, no Zelvo API, no access to other extensions or to the page's own variables.
export interface Installed extends Manifest { id: string; enabled: boolean }

const MAX_FILE = 512 * 1024;

class Extensions {
  private store!: JsonStore<{ list: Installed[] }>;
  private css = new WeakMap<WebContents, string[]>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'extensions.json'), () => ({ list: [] }), 300);
  }

  private dir(id: string): string {
    return path.join(app.getPath('userData'), 'extensions', id);
  }

  list(): Installed[] {
    return this.store.get().list;
  }

  /** Reads an extension folder and copies only the files its manifest names. Returns null if invalid. */
  read(folder: string): { manifest: Manifest; files: Map<string, Buffer> } | null {
    try {
      const manifest = parseManifest(fs.readFileSync(path.join(folder, 'zelvo-extension.json'), 'utf8'));
      if (!manifest) return null;
      const files = new Map<string, Buffer>();
      const root = fs.realpathSync(folder);
      for (const f of [...manifest.js, ...manifest.css]) {
        const real = fs.realpathSync(path.join(folder, f));
        if (!real.startsWith(root + path.sep) || fs.statSync(real).size > MAX_FILE) return null;
        files.set(f, fs.readFileSync(real));
      }
      return { manifest, files };
    } catch {
      return null;
    }
  }

  add(data: { manifest: Manifest; files: Map<string, Buffer> }): string {
    // Reinstalling an extension with the same name updates it.
    const old = this.list().find(e => e.name === data.manifest.name);
    const id = old?.id ?? crypto.randomBytes(8).toString('hex');
    fs.rmSync(this.dir(id), { recursive: true, force: true });
    for (const [name, body] of data.files) {
      const target = path.join(this.dir(id), name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, body);
    }
    this.store.update(d => {
      d.list = [...d.list.filter(e => e.id !== id), { ...data.manifest, id, enabled: true }];
    });
    return id;
  }

  /** Asks for a folder, shows what the extension may touch, then installs it. */
  async install(win: BrowserWindow): Promise<{ ok: boolean; error?: string }> {
    const tr = settings.get('general.language') === 'tr';
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const data = this.read(r.filePaths[0]);
    if (!data) return { ok: false, error: 'invalid' };
    const m = data.manifest;
    const c = await dialog.showMessageBox(win, {
      type: 'warning', buttons: tr ? ['Kur', 'Vazgeç'] : ['Install', 'Cancel'], defaultId: 1, cancelId: 1,
      message: tr ? `"${m.name}" kurulsun mu?` : `Install "${m.name}"?`,
      detail: (tr ? 'Şu sitelerde çalışacak:\n' : 'It will run on:\n') + m.matches.join('\n') + (m.js.length
        ? (tr ? '\n\nBetik içerir: bu sitelerde gördüğün ve yazdığın her şeyi okuyup değiştirebilir. Yalnızca güvendiğin eklentileri kur.' : '\n\nContains scripts: it can read and change everything you see and type on these sites. Only install extensions you trust.')
        : (tr ? '\n\nYalnızca görünümü değiştirir.' : '\n\nIt only changes the appearance.')),
    });
    if (c.response !== 0) return { ok: false };
    this.add(data);
    return { ok: true };
  }

  toggle(id: string, enabled: boolean): void {
    this.store.update(d => {
      const e = d.list.find(x => x.id === id);
      if (e) e.enabled = enabled;
    });
  }

  remove(id: string): void {
    if (!this.list().some(e => e.id === id)) return;
    this.store.update(d => {
      d.list = d.list.filter(e => e.id !== id);
    });
    fs.rmSync(this.dir(id), { recursive: true, force: true });
  }

  /** Call on dom-ready of a normal (not private) tab. */
  async apply(wc: WebContents): Promise<void> {
    for (const key of this.css.get(wc) ?? []) await wc.removeInsertedCSS(key).catch(() => {});
    const keys: string[] = [];
    this.css.set(wc, keys);
    const url = wc.getURL();
    for (const [i, e] of this.list().entries()) {
      if (!e.enabled || !e.matches.some(p => matchPattern(p, url))) continue;
      try {
        for (const f of e.css) keys.push(await wc.insertCSS(fs.readFileSync(path.join(this.dir(e.id), f), 'utf8')));
        const code = e.js.map(f => fs.readFileSync(path.join(this.dir(e.id), f), 'utf8'));
        if (code.length) await wc.executeJavaScriptInIsolatedWorld(2000 + i, code.map(c => ({ code: `(() => {\n${c}\n})();` })));
      } catch (err) {
        console.warn('extension failed', e.name, err);
      }
    }
  }

  flush(): void {
    this.store?.flush();
  }
}

export const extensions = new Extensions();
