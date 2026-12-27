import fs from 'node:fs';
import path from 'node:path';
import { isSealed, openJson, sealJson } from '../shared/sealed';

// B1: set once the start password has been given; every store then writes sealed files.
let dataKey: Buffer | null = null;
const stores = new Set<JsonStore<unknown>>();

export const getDataKey = (): Buffer | null => dataKey;
export function setDataKey(key: Buffer | null): void {
  dataKey = key;
}
/** Writes every file again, sealed or plain according to the key. */
export function rewriteAll(): void {
  for (const s of stores) {
    s.get(); // one that reads late has to be read before it can be written
    s.flush();
  }
}

export class SealedError extends Error {}

/** A data file as an object, opened if it is sealed. */
export function readData(file: string): { value: unknown; sealed: boolean } {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  if (!isSealed(raw)) return { value: raw, sealed: false };
  if (!dataKey) throw new SealedError(path.basename(file));
  return { value: openJson(raw, dataKey, path.basename(file)), sealed: true };
}

/** What has to be written for this value: sealed while the data is encrypted. */
export const sealIfNeeded = (value: unknown, name: string): unknown => (dataKey ? sealJson(value, dataKey, name) : value);

/**
 * Small JSON file store with debounced, atomic writes (write to temp file, then rename).
 * A corrupt file is moved aside instead of crashing the app.
 */
export class JsonStore<T> {
  private data: T | undefined;
  private timer: NodeJS.Timeout | null = null;
  /** Sealed and no key yet: what is held is the fallback, and it must never be written over the file. */
  waiting = false;

  constructor(private file: string, private fallback: () => T, private delay = 400, private plain = false, lazy = false) {
    if (!lazy) this.data = this.read();
    if (!plain) stores.add(this as unknown as JsonStore<unknown>);
  }

  private read(): T {
    this.waiting = false;
    try {
      if (fs.existsSync(this.file)) {
        const { value, sealed } = readData(this.file);
        // Left plain by an interrupted switch or a restored backup: seal it now.
        if (dataKey && !sealed && !this.plain) this.schedule();
        return value as T;
      }
    } catch (e) {
      if (e instanceof SealedError) {
        this.waiting = true;
        return this.fallback();
      }
      try {
        fs.renameSync(this.file, this.file + '.corrupt-' + Date.now());
      } catch {
        /* ignore */
      }
    }
    return this.fallback();
  }

  /** Reads the file again, once the key is there. */
  reload(): void {
    this.data = this.read();
  }

  get(): T {
    return (this.data ??= this.read());
  }

  /** Lets go of the data; it is read again when next needed. */
  unload(): void {
    if (this.timer) this.flush();
    if (!this.waiting) this.data = undefined;
  }

  set(data: T): void {
    this.data = data;
    this.schedule();
  }

  /** Mutate in place, then persist. */
  update(fn: (d: T) => void): void {
    fn(this.get());
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delay);
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.waiting || this.data === undefined) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(dataKey && !this.plain ? sealJson(this.data, dataKey, path.basename(this.file)) : this.data));
    fs.renameSync(tmp, this.file);
  }
}
