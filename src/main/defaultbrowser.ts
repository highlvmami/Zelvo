import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app, shell } from 'electron';

// L5: Windows 10/11 do not let programs make themselves the default browser. Zelvo registers itself as a
// browser for the current user (no admin rights needed) and opens the Windows page where the user picks it.
const run = promisify(execFile);
const KEY = 'HKCU\\Software\\Clients\\StartMenuInternet\\Zelvo';
const URL_PROGID = 'ZelvoURL';
const HTML_PROGID = 'ZelvoHTML';

async function reg(...args: string[]): Promise<void> {
  await run('reg.exe', args, { windowsHide: true });
}

function launchCommand(): string {
  const exe = process.execPath;
  return app.isPackaged ? `"${exe}" "%1"` : `"${exe}" "${app.getAppPath()}" "%1"`;
}

export async function registerBrowser(): Promise<void> {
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
  try {
    const { stdout } = await run('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'], { windowsHide: true });
    return stdout.includes(URL_PROGID);
  } catch {
    return false;
  }
}

/** Registers Zelvo and opens Windows' default apps page on Zelvo's entry. */
export async function makeDefault(): Promise<boolean> {
  try {
    await registerBrowser();
  } catch {
    return false;
  }
  await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Zelvo');
  return true;
}
