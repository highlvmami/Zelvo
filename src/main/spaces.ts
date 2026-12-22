import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { app, session, type Session } from 'electron';
import { settings } from './settings-service';
import { setupSession } from './session-setup';
import { proxyFor } from '../shared/proxy';

// B1: a workspace can keep its own cookies and site data, so a site can be signed in twice.
const PREFIX = 'zelvo-alan-';
const ready = new Set<string>();

const names = (): string[] => settings.get<string>('tabs.isolated').split(',').map(x => x.trim()).filter(Boolean);

export const isIsolated = (space: string): boolean => !!space && names().includes(space);

/** The session partition of a workspace, or undefined for the shared one. */
export function partitionOf(space: string): string | undefined {
  if (!isIsolated(space)) return undefined;
  const part = 'persist:' + PREFIX + crypto.createHash('sha256').update(space).digest('hex').slice(0, 16);
  prepare(part);
  return part;
}

function prepare(part: string): Session {
  const ses = session.fromPartition(part);
  if (!ready.has(part)) {
    ready.add(part);
    setupSession(ses);
    applyProxy(ses);
  }
  return ses;
}

export function setIsolated(space: string, on: boolean): void {
  const list = names().filter(n => n !== space);
  settings.set('tabs.isolated', (on ? [...list, space] : list).join(','));
}

/** Signs the workspace out everywhere, once it no longer has a session of its own. */
export async function forgetSpace(part: string): Promise<void> {
  const ses = session.fromPartition(part);
  await ses.clearStorageData();
  await ses.clearCache();
  await ses.clearAuthCache();
}

/** The normal session and those of the workspaces, also of ones renamed since: what "clear data" has to cover. */
export function userSessions(): Session[] {
  const parts = new Set(ready);
  try {
    for (const d of fs.readdirSync(path.join(app.getPath('userData'), 'Partitions'))) if (d.startsWith(PREFIX)) parts.add('persist:' + d);
  } catch {
    /* no workspace ever had its own session */
  }
  return [session.defaultSession, ...[...parts].map(prepare)];
}

// ---- B5: proxy
function applyProxy(ses: Session): Promise<void> {
  return ses.setProxy(proxyFor(settings.get('privacy.proxyMode'), settings.get('privacy.proxyServer'), settings.get('privacy.proxyBypass')));
}

/** Every session, and the requests that belong to none (updates). */
export async function applyProxies(others: string[]): Promise<void> {
  const all = [...userSessions(), ...others.map(p => session.fromPartition(p))];
  await Promise.all([...all.map(applyProxy), app.setProxy(proxyFor(settings.get('privacy.proxyMode'), settings.get('privacy.proxyServer'), settings.get('privacy.proxyBypass')))]);
  await Promise.all(all.map(s => s.closeAllConnections()));
}
