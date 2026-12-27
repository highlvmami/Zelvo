import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';

/** A4: how often each command is picked in the menu or the command bar, for the short list on top of the menu. */
class MenuUse {
  private store!: JsonStore<Record<string, number>>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'menu.json'), () => ({}), 2000);
  }

  note(action: string): void {
    this.store.update(d => {
      d[action] = (Number(d[action]) || 0) + 1;
      // Old habits fade, so that new ones can take their place.
      if (d[action] > 40) for (const k of Object.keys(d)) if (!(d[k] = Math.floor(d[k] / 2))) delete d[k];
    });
  }

  /** The commands used at least twice, most used first. */
  top(among: (action: string) => boolean, n: number): string[] {
    return Object.entries(this.store.get()).filter(e => e[1] >= 2 && among(e[0])).sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]);
  }

  flush(): void {
    this.store?.flush();
  }
}

export const menuUse = new MenuUse();
