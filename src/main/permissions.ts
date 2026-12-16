import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';

export interface PermissionEntry {
  origin: string;
  permission: string;
  allow: boolean;
  at: number;
}

/** Per-site permission decisions (D4). Kept on disk when "remember" is on; private tabs never persist. */
class PermissionStore {
  private store!: JsonStore<{ entries: PermissionEntry[] }>;
  private memory = new Map<string, boolean>();
  onChange?: () => void;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'permissions.json'), () => ({ entries: [] }));
  }

  get(origin: string, permission: string, ephemeral = false): boolean | undefined {
    const key = origin + '|' + permission;
    if (this.memory.has(key)) return this.memory.get(key);
    if (ephemeral || !settings.get<boolean>('privacy.rememberPermissions')) return undefined;
    return this.store.get().entries.find(e => e.origin === origin && e.permission === permission)?.allow;
  }

  set(origin: string, permission: string, allow: boolean, ephemeral = false): void {
    if (ephemeral || !settings.get<boolean>('privacy.rememberPermissions')) {
      this.memory.set(origin + '|' + permission, allow);
      return;
    }
    this.store.update(d => {
      d.entries = d.entries.filter(e => !(e.origin === origin && e.permission === permission));
      d.entries.push({ origin, permission, allow, at: Date.now() });
    });
    this.onChange?.();
  }

  list(): PermissionEntry[] {
    return [...this.store.get().entries].sort((a, b) => a.origin.localeCompare(b.origin));
  }

  remove(origin: string, permission?: string): void {
    this.store.update(d => (d.entries = d.entries.filter(e => !(e.origin === origin && (!permission || e.permission === permission)))));
    for (const k of [...this.memory.keys()]) if (k.startsWith(origin + '|') && (!permission || k === origin + '|' + permission)) this.memory.delete(k);
    this.onChange?.();
  }

  clear(): void {
    this.store.set({ entries: [] });
    this.memory.clear();
    this.onChange?.();
  }

  flush(): void {
    this.store?.flush();
  }
}

export const permissions = new PermissionStore();
