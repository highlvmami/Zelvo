import type { Input } from 'electron';

/** Keyboard shortcut table. Kept as data so it can be made user-editable later. */
export const DEFAULT_SHORTCUTS: Record<string, string[]> = {
  'tab.new': ['Ctrl+T'],
  'tab.close': ['Ctrl+W', 'Ctrl+F4'],
  'tab.reopen': ['Ctrl+Shift+T'],
  'tab.next': ['Ctrl+Tab', 'Ctrl+PageDown'],
  'tab.prev': ['Ctrl+Shift+Tab', 'Ctrl+PageUp'],
  'tab.duplicate': ['Ctrl+Shift+K'],
  'nav.back': ['Alt+Left'],
  'nav.forward': ['Alt+Right'],
  'nav.reload': ['Ctrl+R', 'F5'],
  'nav.hardReload': ['Ctrl+Shift+R', 'Ctrl+F5', 'Shift+F5'],
  'nav.home': ['Alt+Home'],
  'ui.focusAddress': ['Ctrl+L', 'Alt+D'],
  'ui.nextPane': ['F6'],
  'ui.prevPane': ['Shift+F6'],
  'ui.find': ['Ctrl+F'],
  'zoom.in': ['Ctrl+=', 'Ctrl+Plus', 'Ctrl+Shift+=', 'Ctrl+Shift+Plus'],
  'zoom.out': ['Ctrl+-', 'Ctrl+Minus'],
  'zoom.reset': ['Ctrl+0'],
  'page.print': ['Ctrl+P'],
  'page.save': ['Ctrl+S'],
  'app.devtools': ['F12', 'Ctrl+Shift+I'],
  'app.fullscreen': ['F11'],
  'open.history': ['Ctrl+H'],
  'open.downloads': ['Ctrl+J'],
  'open.bookmarks': ['Ctrl+Shift+O'],
  'open.settings': ['Ctrl+,'],
  'bookmark.toggle': ['Ctrl+D'],
  'ui.toggleBookmarksBar': ['Ctrl+Shift+B'],
  'app.quit': ['Ctrl+Shift+Q'],
  'split.toggle': ['Ctrl+Shift+S'],
  'tab.newPrivate': ['Ctrl+Shift+N'],
  'window.new': ['Ctrl+N'],
  'tab.search': ['Ctrl+Shift+A'],
  'app.panic': ['Ctrl+Shift+Space'],
  'window.reopen': ['Ctrl+Alt+Shift+T'],
  'open.clipboard': ['Ctrl+Alt+V'],
  'privacy.lastHour': ['Ctrl+Shift+Delete'],
  'ui.share': ['Ctrl+Shift+H'],
  'view.cssOff': ['Ctrl+Alt+Shift+C'],
  'search.modeNone': ['Ctrl+Alt+1'],
  'search.modeLesson': ['Ctrl+Alt+2'],
  'search.modeWork': ['Ctrl+Alt+3'],
  'video.faster': ['Alt+.'],
  'video.slower': ['Alt+,'],
  'ui.command': ['Ctrl+K'],
  'app.lock': ['Ctrl+Shift+L'],
  'page.screenshotFull': ['Ctrl+Shift+X'],
  'page.reader': ['Alt+R'],
  'media.pip': ['Alt+P'],
  'panel.toggle': ['Ctrl+Shift+E'],
  'focus.toggle': ['F10'],
  'open.tasks': ['Shift+Escape'],
};

const KEY_ALIASES: Record<string, string> = {
  '+': 'Plus', '-': 'Minus', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ' ': 'Space', Esc: 'Escape',
};

export function inputToAccelerator(input: Pick<Input, 'key' | 'control' | 'shift' | 'alt' | 'meta'>): string {
  let key = KEY_ALIASES[input.key] ?? input.key;
  if (key.length === 1) key = key.toUpperCase();
  const parts: string[] = [];
  if (input.control || input.meta) parts.push('Ctrl');
  if (input.alt) parts.push('Alt');
  if (input.shift) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

export function normalizeAccelerator(acc: string): string {
  const parts = acc.split('+').filter(Boolean);
  const mods = ['Ctrl', 'Alt', 'Shift'].filter(m => parts.includes(m));
  const key = parts.filter(p => !['Ctrl', 'Alt', 'Shift'].includes(p)).join('+') || (acc.endsWith('++') ? 'Plus' : '');
  const k = key.length === 1 ? key.toUpperCase() : key;
  return [...mods, k].join('+');
}

export class ShortcutMap {
  private map = new Map<string, string>();

  constructor(table: Record<string, string[]> = DEFAULT_SHORTCUTS) {
    this.load(table);
  }

  load(table: Record<string, string[]>): void {
    this.map.clear();
    for (const [action, accs] of Object.entries(table)) for (const a of accs) this.map.set(normalizeAccelerator(a), action);
  }

  match(input: Pick<Input, 'key' | 'control' | 'shift' | 'alt' | 'meta'>): string | undefined {
    const acc = inputToAccelerator(input);
    const direct = this.map.get(acc);
    if (direct) return direct;
    // Ctrl+1..9 tab switching
    const m = /^Ctrl\+([1-9])$/.exec(acc);
    if (m) return 'tab.index.' + (Number(m[1]) - 1);
    return undefined;
  }
}
