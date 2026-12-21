import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { app } from 'electron';
import { getDataKey, JsonStore } from './store';
import { coerceSetting, defaultSettings, mergeSettings, type SettingsValues } from '../shared/settings';

class SettingsService extends EventEmitter {
  private store!: JsonStore<SettingsValues>;
  private values: SettingsValues = defaultSettings();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'settings.json'), () => ({}));
    this.values = mergeSettings(this.store.get());
    if (this.store.waiting) this.values = { ...this.values, ...this.readBoot() };
  }

  /** The settings file is sealed and the password was just given. */
  reload(): void {
    this.store.reload();
    this.values = mergeSettings(this.store.get());
    this.writeBoot();
  }

  // The few values needed before the password: sealed settings cannot be read that early.
  private static BOOT = ['general.language', 'appearance.theme', 'advanced.hardwareAcceleration', 'advanced.smoothScrolling', 'advanced.middleScroll'];
  private bootFile(): string {
    return path.join(app.getPath('userData'), 'boot.json');
  }

  private readBoot(): SettingsValues {
    try {
      const d = JSON.parse(fs.readFileSync(this.bootFile(), 'utf8')) as SettingsValues;
      return Object.fromEntries(SettingsService.BOOT.map(k => [k, coerceSetting(k, d[k])]).filter(e => e[1] !== undefined)) as SettingsValues;
    } catch {
      return {};
    }
  }

  writeBoot(): void {
    try {
      if (getDataKey()) fs.writeFileSync(this.bootFile(), JSON.stringify(Object.fromEntries(SettingsService.BOOT.map(k => [k, this.values[k]]))));
      else fs.rmSync(this.bootFile(), { force: true });
    } catch {
      /* the defaults are used */
    }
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
    if (getDataKey()) this.writeBoot();
  }
}

export const settings = new SettingsService();
