import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { customDir } from './backgrounds';
import { parseMap, pickLook, wantedLook, type SavedLook } from '../shared/looks';
import type { SettingsValues } from '../shared/settings';

interface Data {
  looks: SavedLook[];
  /** The theme that was put on by the schedule or a workspace; '' while the user's own look is on. */
  auto: string;
  /** The user's own look, kept while an automatic theme is on. */
  own: SettingsValues | null;
}

const COLOR_KEYS = ['appearance.theme', 'appearance.accent', 'appearance.customColors', 'appearance.colorFrame', 'appearance.colorTab', 'appearance.colorPanel', 'appearance.colorText'];

/** K1-K4: saved themes, and the rules that switch them. */
class Themes extends EventEmitter {
  private store!: JsonStore<Data>;
  private space = '';
  private colorsOn = false;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'themes.json'), () => ({ looks: [], auto: '', own: null }));
    this.colorsOn = settings.get<boolean>('background.autoColor');
    settings.on('change', (key: string) => {
      // A whole theme or a reset brings its own colours; only the switch itself puts the old ones back.
      if (key === '*') this.autoColorByTheme();
      if (key === 'background.autoColor') this.autoColorChanged();
      if (key === '*' || key.startsWith('theme.') || key === 'tabs.spacesEnabled') this.follow();
    });
    setInterval(() => settings.get<boolean>('theme.schedule') && this.follow(), 60_000).unref();
  }

  list(): { id: string; name: string; accent: string; frame: string; on: boolean }[] {
    const d = this.store.get();
    return d.looks.map(l => ({ id: l.id, name: l.name, accent: String(l.values['appearance.accent']), frame: String(l.values['appearance.colorFrame']), on: l.id === d.auto }));
  }

  /** Saves what is on now. The same name replaces the older theme. */
  save(name: string): void {
    const n = name.trim().slice(0, 40);
    const d = this.store.get();
    const old = d.looks.find(l => l.name.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'));
    if (!n || (!old && d.looks.length >= 50)) return;
    const values = pickLook(settings.all());
    this.store.update(x => {
      if (old) old.values = values;
      else x.looks.push({ id: crypto.randomUUID(), name: n, values });
    });
    this.emit('change');
  }

  apply(id: string): void {
    const l = this.store.get().looks.find(x => x.id === id);
    if (l) settings.setMany(l.values);
  }

  remove(id: string): void {
    this.store.update(d => {
      d.looks = d.looks.filter(l => l.id !== id);
    });
    for (const k of ['theme.day', 'theme.night']) if (settings.get(k) === id) settings.set(k, '');
    const map = parseMap(settings.get('theme.spaces'));
    settings.set('theme.spaces', JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, v]) => v !== id))));
    this.emit('change');
  }

  /** A reset drops the automatic theme without bringing the look from before it back. */
  forget(): void {
    this.store.update(x => {
      x.auto = '';
      x.own = null;
    });
    this.emit('change');
  }

  spaceChanged(space: string): void {
    this.space = space;
    this.follow();
  }

  /** Only acts when the wanted theme changes, so changes made by hand stay until the next switch. */
  private follow(): void {
    const d = this.store.get();
    const now = new Date();
    let want = wantedLook(settings.all(), this.space, now.getHours() * 60 + now.getMinutes());
    if (!d.looks.some(l => l.id === want)) want = '';
    if (want === d.auto) return;
    const own = d.auto ? d.own : pickLook(settings.all());
    this.store.update(x => {
      x.auto = want;
      x.own = want ? own : null;
    });
    if (want) this.apply(want);
    else if (own) settings.setMany(own);
    this.emit('change');
  }

  /** A theme or a reset that turns it on keeps the colours it had as the ones to go back to; one that turns it off brings its own. */
  private autoColorByTheme(): void {
    const on = settings.get<boolean>('background.autoColor');
    if (on && !this.colorsOn) this.saveColors();
    this.colorsOn = on;
  }

  private saveColors(): void {
    const all = settings.all();
    settings.set('background.colorsBefore', JSON.stringify(Object.fromEntries(COLOR_KEYS.map(k => [k, all[k]]))));
  }

  /** K2: turning the picture's colours off brings the colours from before back. */
  private autoColorChanged(): void {
    const on = settings.get<boolean>('background.autoColor');
    if (on === this.colorsOn) return;
    this.colorsOn = on;
    const all = settings.all();
    if (on) this.saveColors();
    else {
      try {
        const old = JSON.parse(String(all['background.colorsBefore'] || '{}')) as SettingsValues;
        settings.setMany(Object.fromEntries(COLOR_KEYS.filter(k => k in old).map(k => [k, old[k]])));
      } catch {
        /* keep the colours */
      }
    }
  }

  flush(): void {
    this.store?.flush();
  }
}

export const themes = new Themes();

/** K2: the background picture itself, for the new tab page to read its colours. Videos are left out. */
export function backgroundData(kind: string, id: string): string {
  const file = kind === 'builtin' ? path.join(app.getAppPath(), 'assets', 'backgrounds', path.basename(id) + '.svg') : path.join(customDir(), path.basename(id));
  const types: Record<string, string> = { '.svg': 'svg+xml', '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp', '.gif': 'gif', '.avif': 'avif', '.bmp': 'bmp' };
  const type = types[path.extname(file).toLowerCase()];
  try {
    return type && fs.statSync(file).size < 30 * 1024 * 1024 ? `data:image/${type};base64,${fs.readFileSync(file).toString('base64')}` : '';
  } catch {
    return '';
  }
}
