import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { EventEmitter } from 'node:events';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';

// M4: whole pages saved as one MHTML file each, readable without a connection.
export interface Saved { id: string; url: string; title: string; size: number; savedAt: number }

class Offline extends EventEmitter {
  private store!: JsonStore<{ pages: Saved[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'offline.json'), () => ({ pages: [] }), 300);
  }

  private file(id: string): string {
    return path.join(app.getPath('userData'), 'offline', id + '.mhtml');
  }

  list(): Saved[] {
    return this.store.get().pages;
  }

  async save(wc: WebContents): Promise<boolean> {
    const url = wc.getURL();
    if (!/^https?:/.test(url)) return false;
    const id = crypto.randomBytes(10).toString('hex');
    try {
      fs.mkdirSync(path.dirname(this.file(id)), { recursive: true });
      await wc.savePage(this.file(id), 'MHTML');
    } catch {
      return false;
    }
    const old = this.list().find(p => p.url === url);
    if (old) this.remove(old.id);
    this.store.update(d => d.pages.unshift({ id, url, title: wc.getTitle() || url, size: fs.statSync(this.file(id)).size, savedAt: Date.now() }));
    this.emit('change');
    return true;
  }

  fileUrl(id: string): string {
    return this.list().some(p => p.id === id) ? pathToFileURL(this.file(id)).href : '';
  }

  remove(id: string): void {
    if (!this.list().some(p => p.id === id)) return;
    fs.rmSync(this.file(id), { force: true });
    this.store.update(d => {
      d.pages = d.pages.filter(p => p.id !== id);
    });
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const offline = new Offline();
