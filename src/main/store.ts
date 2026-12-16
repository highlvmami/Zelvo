import fs from 'node:fs';
import path from 'node:path';

/**
 * Small JSON file store with debounced, atomic writes (write to temp file, then rename).
 * A corrupt file is moved aside instead of crashing the app.
 */
export class JsonStore<T> {
  private data: T;
  private timer: NodeJS.Timeout | null = null;

  constructor(private file: string, fallback: () => T, private delay = 400) {
    this.data = this.read(fallback);
  }

  private read(fallback: () => T): T {
    try {
      if (fs.existsSync(this.file)) return JSON.parse(fs.readFileSync(this.file, 'utf8')) as T;
    } catch {
      try {
        fs.renameSync(this.file, this.file + '.corrupt-' + Date.now());
      } catch {
        /* ignore */
      }
    }
    return fallback();
  }

  get(): T {
    return this.data;
  }

  set(data: T): void {
    this.data = data;
    this.schedule();
  }

  /** Mutate in place, then persist. */
  update(fn: (d: T) => void): void {
    fn(this.data);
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
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}
