import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

let checked = false;

/** K5: true once, on the first start of a new version (not on a fresh install). */
export function versionChanged(): boolean {
  if (checked) return false;
  checked = true;
  const file = path.join(app.getPath('userData'), 'version.txt');
  let old = '';
  try {
    old = fs.readFileSync(file, 'utf8').trim();
  } catch {
    // Versions before 1.6 did not write this file; a profile with settings is an upgrade.
    if (fs.existsSync(path.join(app.getPath('userData'), 'settings.json'))) old = '?';
  }
  try {
    fs.writeFileSync(file, app.getVersion());
  } catch {
    /* ignore */
  }
  return !!old && old !== app.getVersion();
}
