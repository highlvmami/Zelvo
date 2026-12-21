import path from 'node:path';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { stats } from './stats';
import { notes } from './notes';
import { bookmarks } from './bookmarks';
import { downloads } from './downloads';
import { todos } from './todos';
import { themes } from './themes';
import { BADGES, earned, type Counts } from '../shared/badges';

/** E3: badges for things done in Zelvo, counted from data already on this computer. */
class Badges extends EventEmitter {
  private store!: JsonStore<{ got: Record<string, number>; seeded: boolean }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'badges.json'), () => ({ got: {}, seeded: false }));
    setTimeout(() => this.check(), 20_000).unref();
    setInterval(() => this.check(), 5 * 60_000).unref();
  }

  counts(): Counts {
    const days = Object.values(stats.data());
    return {
      pages: days.reduce((a, d) => a + d.pages, 0),
      searches: days.reduce((a, d) => a + d.searches, 0),
      blocked: days.reduce((a, d) => a + d.blocked, 0),
      days: days.filter(d => d.pages > 0).length,
      notes: notes.list().length,
      bookmarks: bookmarks.list().length,
      downloads: downloads.list().filter(d => d.state === 'completed').length,
      todos: todos.list().filter(t => t.done).length,
      themes: themes.list().length,
    };
  }

  list(): { id: string; tr: string; en: string; trDesc: string; enDesc: string; have: number; need: number; at: number }[] {
    const c = this.counts();
    const got = this.store.get().got;
    return BADGES.map(b => ({ id: b.id, tr: b.tr, en: b.en, trDesc: b.trDesc, enDesc: b.enDesc, have: Math.min(c[b.count], b.need), need: b.need, at: got[b.id] ?? 0 }));
  }

  /** Newly earned badges are announced; the ones earned before the first check are recorded quietly. */
  check(): string[] {
    if (!settings.get<boolean>('fun.badges')) return [];
    const d = this.store.get();
    const fresh = earned(this.counts()).filter(id => !d.got[id]);
    if (!fresh.length) return [];
    this.store.update(x => {
      for (const id of fresh) x.got[id] = Date.now();
      x.seeded = true;
    });
    if (d.seeded) this.emit('earned', fresh);
    return fresh;
  }

  flush(): void {
    this.store?.flush();
  }
}

export const badges = new Badges();
