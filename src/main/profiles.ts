import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { app } from 'electron';

// L1: user profiles. Each profile is a separate data folder (cookies, history, settings, everything),
// so two profiles can run side by side, each with its own window.

export interface Profile { id: string; name: string; color: string; createdAt: number }

const COLORS = ['#5b5fef', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b'];
let root = '';
let current = 'default';

function file(): string {
  return path.join(root, 'profiles.json');
}

export function listProfiles(): Profile[] {
  let list: Profile[] = [];
  try {
    list = JSON.parse(fs.readFileSync(file(), 'utf8')).profiles ?? [];
  } catch {
    /* none yet */
  }
  if (!list.some(p => p.id === 'default')) list.unshift({ id: 'default', name: 'Kişisel', color: COLORS[0], createdAt: 0 });
  return list;
}

function save(list: Profile[]): void {
  fs.writeFileSync(file() + '.tmp', JSON.stringify({ profiles: list }, null, 1));
  fs.renameSync(file() + '.tmp', file());
}

/** Must run before anything reads app.getPath('userData'). */
export function selectProfileFromArgs(argv: string[]): void {
  // M10: the portable build keeps everything next to the exe.
  const portable = process.env.PORTABLE_EXECUTABLE_DIR;
  if (portable) app.setPath('userData', path.join(portable, 'ZelvoVeri'));
  root = app.getPath('userData');
  const arg = argv.find(a => a.startsWith('--profile='))?.slice(10) ?? 'default';
  if (arg !== 'default' && /^[a-z0-9-]{1,40}$/.test(arg) && listProfiles().some(p => p.id === arg)) {
    current = arg;
    const dir = path.join(root, 'Profiles', arg);
    fs.mkdirSync(dir, { recursive: true });
    app.setPath('userData', dir);
  }
}

export function currentProfile(): Profile {
  return listProfiles().find(p => p.id === current) ?? listProfiles()[0];
}

export function createProfile(name: string): Profile {
  const list = listProfiles();
  const p: Profile = {
    id: crypto.randomBytes(4).toString('hex'),
    name: name.trim().slice(0, 40) || `Profil ${list.length + 1}`,
    color: COLORS[list.length % COLORS.length],
    createdAt: Date.now(),
  };
  list.push(p);
  save(list);
  return p;
}

export function renameProfile(id: string, name: string): void {
  const list = listProfiles();
  const p = list.find(x => x.id === id);
  if (p && name.trim()) {
    p.name = name.trim().slice(0, 40);
    save(list);
  }
}

/** Deletes a profile and its data folder. The default and the running profile cannot be deleted. */
export function deleteProfile(id: string): boolean {
  if (id === 'default' || id === current) return false;
  const list = listProfiles().filter(p => p.id !== id);
  save(list);
  try {
    fs.rmSync(path.join(root, 'Profiles', id), { recursive: true, force: true });
  } catch {
    /* in use by another window: the folder stays, the profile is gone from the list */
  }
  return true;
}

export function openProfile(id: string): void {
  if (!listProfiles().some(p => p.id === id)) return;
  const args = app.isPackaged ? [] : [app.getAppPath()];
  spawn(process.execPath, [...args, `--profile=${id}`], { detached: true, stdio: 'ignore' }).unref();
}
