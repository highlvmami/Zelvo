import { EventEmitter } from 'node:events';
import { settings } from './settings-service';
import { splitList } from '../shared/search';

/** Focus mode (E5): a calmer window and, optionally, blocked distracting sites for a set time. */
class FocusMode extends EventEmitter {
  active = false;
  until = 0;
  private timer: NodeJS.Timeout | null = null;

  start(): void {
    const mins = settings.get<number>('focus.minutes') || 0;
    this.active = true;
    this.until = mins > 0 ? Date.now() + mins * 60_000 : 0;
    if (this.timer) clearTimeout(this.timer);
    if (this.until) this.timer = setTimeout(() => this.stop(), mins * 60_000);
    this.emit('change', this.state());
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.active = false;
    this.until = 0;
    this.emit('change', this.state());
  }

  toggle(): void {
    if (this.active) this.stop();
    else this.start();
  }

  state(): { on: boolean; until: number } {
    return { on: this.active, until: this.until };
  }

  /** True when a top-level navigation to this URL should be stopped. */
  blocks(url: string): boolean {
    if (!this.active || !settings.get<boolean>('focus.block')) return false;
    let host = '';
    try {
      host = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return false;
    }
    return splitList(settings.get<string>('focus.sites')).some(s => host === s || host.endsWith('.' + s));
  }
}

export const focus = new FocusMode();
