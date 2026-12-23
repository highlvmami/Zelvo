import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { app, shell } from 'electron';

// L5: Windows 10/11 and Linux desktop environments do not let programs silently hijack the default browser.
// On Windows, Zelvo registers itself in HKCU and opens Default Apps. On Linux, it writes a .desktop file
// and delegates to xdg-settings / xdg-mime.
const run = promisify(execFile);
const KEY = 'HKCU\\Software\\Clients\\StartMenuInternet\\Zelvo';
const URL_PROGID = 'ZelvoURL';
const HTML_PROGID = 'ZelvoHTML';
const DESKTOP_ID = 'zelvo.desktop';

async function reg(...args: string[]): Promise<void> {
  await run('reg.exe', args, { windowsHide: true });
}

function launchCommand(): string {
  const exe = process.execPath;
  return app.isPackaged ? `"${exe}" "%1"` : `"${exe}" "${app.getAppPath()}" "%1"`;
}

function linuxDesktopDir(): string {
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'applications');
}

function linuxExecCommand(): string {
  const exe = process.env.APPIMAGE || process.execPath;
  return app.isPackaged ? `"${exe}" %u` : `"${exe}" "${app.getAppPath()}" %u`;
}

async function registerLinuxBrowser(): Promise<void> {
  const dir = linuxDesktopDir();
  fs.mkdirSync(dir, { recursive: true });
  const icon = path.join(app.getAppPath(), 'assets', 'logo', 'zelvo-256.png');
  const desktop = [
    '[Desktop Entry]',
    'Version=1.0',
    'Name=Zelvo',
    'GenericName=Web Browser',
    'Comment=Zelvo web browser',
    `Exec=${linuxExecCommand()}`,
    `Icon=${fs.existsSync(icon) ? icon : 'zelvo'}`,
    'Terminal=false',
    'Type=Application',
    'Categories=Network;WebBrowser;',
    'MimeType=text/html;text/xml;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;application/pdf;image/svg+xml;image/webp;',
    'StartupNotify=true',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, DESKTOP_ID), desktop, 'utf8');
  await run('update-desktop-database', [dir]).catch(() => { /* optional */ });
}

export async function registerBrowser(): Promise<void> {
  if (process.platform === 'linux') return registerLinuxBrowser();
  if (process.platform !== 'win32') return;
  const exe = process.execPath;
  const cmd = launchCommand();
  const add = (key: string, name: string | null, value: string) => reg('add', key, ...(name === null ? ['/ve'] : ['/v', name]), '/d', value, '/f');
  for (const [id, label] of [[URL_PROGID, 'Zelvo URL'], [HTML_PROGID, 'Zelvo HTML Document']] as const) {
    const k = `HKCU\\Software\\Classes\\${id}`;
    await add(k, null, label);
    if (id === URL_PROGID) await add(k, 'URL Protocol', '');
    await add(`${k}\\DefaultIcon`, null, `"${exe}",0`);
    await add(`${k}\\shell\\open\\command`, null, cmd);
  }
  await add(KEY, null, 'Zelvo');
  await add(`${KEY}\\DefaultIcon`, null, `"${exe}",0`);
  await add(`${KEY}\\shell\\open\\command`, null, `"${exe}"`);
  await add(`${KEY}\\Capabilities`, 'ApplicationName', 'Zelvo');
  await add(`${KEY}\\Capabilities`, 'ApplicationDescription', 'Zelvo web browser');
  await add(`${KEY}\\Capabilities`, 'ApplicationIcon', `"${exe}",0`);
  for (const p of ['http', 'https']) await add(`${KEY}\\Capabilities\\URLAssociations`, p, URL_PROGID);
  for (const e of ['.htm', '.html', '.shtml', '.xhtml', '.svg', '.pdf', '.webp']) await add(`${KEY}\\Capabilities\\FileAssociations`, e, HTML_PROGID);
  await add('HKCU\\Software\\RegisteredApplications', 'Zelvo', 'Software\\Clients\\StartMenuInternet\\Zelvo\\Capabilities');
}

export async function isDefaultBrowser(): Promise<boolean> {
  if (process.platform === 'linux') {
    try {
      const { stdout } = await run('xdg-settings', ['get', 'default-web-browser']);
      return stdout.trim() === DESKTOP_ID;
    } catch {
      return false;
    }
  }
  if (process.platform !== 'win32') return app.isDefaultProtocolClient('https');
  try {
    const { stdout } = await run('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'], { windowsHide: true });
    return stdout.includes(URL_PROGID);
  } catch {
    return false;
  }
}

/** Registers Zelvo and opens the OS default-browser flow (or sets it directly on Linux via xdg-settings). */
export async function makeDefault(): Promise<boolean> {
  try {
    await registerBrowser();
  } catch {
    return false;
  }
  if (process.platform === 'linux') {
    try {
      await run('xdg-settings', ['set', 'default-web-browser', DESKTOP_ID]);
      await run('xdg-mime', ['default', DESKTOP_ID, 'x-scheme-handler/http', 'x-scheme-handler/https', 'text/html']).catch(() => { /* optional */ });
      return true;
    } catch {
      return false;
    }
  }
  if (process.platform !== 'win32') return app.setAsDefaultProtocolClient('http') && app.setAsDefaultProtocolClient('https');
  await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Zelvo');
  return true;
}
