import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

// The way out when the start password is forgotten and there is no recovery code:
// the profile's data is erased, so getting past the lock this way reveals nothing.
const MARKER = 'reset.pending';
// Other profiles and the list of profiles are not part of this one.
const KEEP = new Set(['Profiles', 'profiles.json', 'lockfile']);

export function requestReset(): void {
  fs.writeFileSync(path.join(app.getPath('userData'), MARKER), '');
  app.relaunch({ args: process.argv.slice(1) });
  app.exit(0);
}

/** Runs before anything reads the data folder. */
export function applyPendingReset(): void {
  const dir = app.getPath('userData');
  if (!fs.existsSync(path.join(dir, MARKER))) return;
  let failed = false;
  for (const name of fs.readdirSync(dir)) {
    if (KEEP.has(name) || name === MARKER) continue;
    try {
      fs.rmSync(path.join(dir, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      failed = true;
    }
  }
  // The marker stays if something was still in use, so the next start finishes the job.
  if (!failed) fs.rmSync(path.join(dir, MARKER), { force: true });
}
