import { app } from 'electron';
import { settings } from './settings-service';
import { currentProfile } from './profiles';

/** What a shortcut has to start: the portable build runs from a temporary folder, so its own file is named instead. */
export function launcher(): { file: string; args: string[] } {
  const profile = currentProfile().id;
  return {
    file: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
    args: [...(app.isPackaged ? [] : [`"${app.getAppPath()}"`]), ...(profile === 'default' ? [] : ['--profile=' + profile])],
  };
}

const TASKS: [flag: string, action: string, tr: string, en: string][] = [
  ['--new-tab', 'tab.new', 'Yeni sekme', 'New tab'],
  ['--new-window', 'window.new', 'Yeni pencere', 'New window'],
  ['--private', 'tab.newPrivate', 'Yeni gizli sekme', 'New private tab'],
];

/** A3: the action asked for on the command line, '' for none. */
export const taskAction = (argv: string[]): string => TASKS.find(([flag]) => argv.includes(flag))?.[1] ?? '';

/** The right-click menu of the taskbar button. */
function apply(): void {
  const { file, args } = launcher();
  const tr = settings.get('general.language') !== 'en';
  app.setUserTasks(TASKS.filter(([, action]) => action !== 'tab.newPrivate' || settings.get<boolean>('tabs.private')).map(([flag, , a, b]) => ({
    program: file, arguments: [...args, flag].join(' '), iconPath: file, iconIndex: 0, title: tr ? a : b, description: tr ? a : b,
  })));
}

export function initTaskbar(): void {
  // Only the installed program has the taskbar button these belong to; profiles share it, so the main one writes them.
  if (!app.isPackaged || currentProfile().id !== 'default') return;
  apply();
  settings.on('change', (key: string) => {
    if (key === 'general.language' || key === 'tabs.private' || key === '*') apply();
  });
}
