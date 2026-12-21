import { BrowserWindow, clipboard } from 'electron';
import { EventEmitter } from 'node:events';
import { settings } from './settings-service';

/**
 * P6: the last 20 texts copied, kept in memory only. They are gone when Zelvo closes.
 * Only checked while a Zelvo window is in front, so copies made in other programs while
 * Zelvo is in the background are not seen.
 */
class ClipHistory extends EventEmitter {
  private items: { text: string; at: number }[] = [];
  private last = '';
  private timer: NodeJS.Timeout | null = null;

  init(): void {
    const sync = () => {
      const on = settings.get<boolean>('tools.clipboardHistory');
      if (on && !this.timer) {
        void Promise.resolve(clipboard.readText()).then(t => (this.last = t));
        this.timer = setInterval(() => void this.check(), 1200);
        this.timer.unref();
      } else if (!on && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
        this.clear();
      }
    };
    settings.on('change', (key: string) => (key === 'tools.clipboardHistory' || key === '*') && sync());
    sync();
  }

  private async check(): Promise<void> {
    if (!BrowserWindow.getFocusedWindow()) return;
    const text = await clipboard.readText();
    if (text === this.last) return;
    this.last = text;
    if (!text.trim() || text.length > 5000) return;
    this.items = [{ text, at: Date.now() }, ...this.items.filter(x => x.text !== text)].slice(0, 20);
    this.emit('change');
  }

  list(): { text: string; at: number }[] {
    return this.items;
  }

  copy(i: number): void {
    const item = this.items[i];
    if (!item) return;
    this.last = item.text;
    clipboard.writeText(item.text);
  }

  remove(i: number): void {
    this.items.splice(i, 1);
    this.emit('change');
  }

  clear(): void {
    this.items = [];
    this.emit('change');
  }
}

export const clipHistory = new ClipHistory();
