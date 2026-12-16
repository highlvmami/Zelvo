import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

// L7: a small local error log and "did Zelvo close properly last time?" tracking.
let dir = '';
let unclean = false;

export function logDir(): string {
  return dir;
}

export function log(kind: string, detail: unknown): void {
  if (!dir) return;
  try {
    const file = path.join(dir, 'zelvo.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 1024 * 1024) fs.renameSync(file, path.join(dir, 'zelvo.old.log'));
    const text = detail instanceof Error ? `${detail.message}\n${detail.stack ?? ''}` : typeof detail === 'string' ? detail : JSON.stringify(detail);
    fs.appendFileSync(file, `[${new Date().toISOString()}] ${app.getVersion()} ${kind}: ${text}\n`);
  } catch {
    /* logging must never crash the app */
  }
}

/** Call once after the profile is chosen. Returns whether the previous run ended without a clean exit. */
export function initCrashLog(): boolean {
  dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  const flag = path.join(dir, 'running.flag');
  unclean = fs.existsSync(flag);
  if (unclean) log('startup', 'previous session did not exit cleanly');
  fs.writeFileSync(flag, String(process.pid));
  process.on('uncaughtException', e => log('uncaughtException', e));
  process.on('unhandledRejection', e => log('unhandledRejection', e instanceof Error ? e : String(e)));
  app.on('render-process-gone', (_e, wc, d) => {
    if (d.reason !== 'clean-exit') log('render-process-gone', { url: wc.getURL().slice(0, 200), reason: d.reason, exitCode: d.exitCode });
  });
  app.on('child-process-gone', (_e, d) => {
    if (d.reason !== 'clean-exit') log('child-process-gone', { type: d.type, reason: d.reason, exitCode: d.exitCode, name: d.name });
  });
  return unclean;
}

export function markCleanExit(): void {
  try {
    fs.rmSync(path.join(dir, 'running.flag'), { force: true });
  } catch {
    /* ignore */
  }
}
