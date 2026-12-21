import { EventEmitter } from 'node:events';
import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';
import { coerceSetting, defaultSettings, mergeSettings, type SettingsValues } from '../shared/settings';

class SettingsService extends EventEmitter {
  private store!: JsonStore<SettingsValues>;
  private values: SettingsValues = defaultSettings();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'settings.json'), () => ({}));
    this.values = mergeSettings(this.store.get());
  }

  all(): SettingsValues {
    return { ...this.values };
  }

  get<T = unknown>(key: string): T {
    return this.values[key] as T;
  }

  set(key: string, value: unknown): boolean {
    const v = coerceSetting(key, value);
    if (v === undefined) return false;
    this.values[key] = v;
    this.store.set(this.values);
    this.emit('change', key, v, this.all());
    return true;
  }

  /** Several values as one change ('*'), so a whole theme does not redraw everything for each key. */
  setMany(values: SettingsValues): void {
    let n = 0;
    for (const [key, value] of Object.entries(values)) {
      const v = coerceSetting(key, value);
      if (v === undefined || v === this.values[key]) continue;
      this.values[key] = v;
      n++;
    }
    if (!n) return;
    this.store.set(this.values);
    this.emit('change', '*', undefined, this.all());
  }

  reset(key?: string): void {
    const defs = defaultSettings();
    if (key) this.values[key] = defs[key];
    else this.values = defs;
    this.store.set(this.values);
    this.emit('change', key ?? '*', key ? this.values[key] : undefined, this.all());
  }

  flush(): void {
    this.store?.flush();
  }
}

export const settings = new SettingsService();
