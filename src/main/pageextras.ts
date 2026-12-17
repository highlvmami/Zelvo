import { type BrowserWindow, type WebContents } from 'electron';
import { settings } from './settings-service';
import { Popup, escHtml } from './popup';
import { COOKIE_CSS, scrollbarCss } from './pagetweaks';

/** F6 and I5: style sheets added to each page as it loads. */
export function styleExtras(wc: WebContents): void {
  if (!/^(https?|file):/.test(wc.getURL())) return;
  const bar = scrollbarCss(settings.get<string>('appearance.scrollbar'), settings.get<string>('appearance.accent'));
  if (bar) wc.insertCSS(bar).catch(() => {});
  if (settings.get<boolean>('privacy.hideCookieBanners')) wc.insertCSS(COOKIE_CSS, { cssOrigin: 'user' }).catch(() => {});
}

/** F4: the address of the link under the pointer, at the bottom of the window. */
export function linkStatus(win: BrowserWindow, wc: WebContents, box: Popup): void {
  wc.on('update-target-url', (_e, url) => {
    const side = settings.get<string>('appearance.linkStatus');
    if (!url || side === 'off') return box.hide();
    const [w, h] = win.getContentSize();
    const width = Math.min(Math.max(160, url.length * 7 + 30), Math.round(w * 0.6));
    box.show('status', `<div class="u">${escHtml(url)}</div>`, { x: side === 'right' ? w - width - 6 : 6, y: h - 36, width, height: 32 });
  });
  wc.on('did-start-navigation', () => box.hide());
}

/** J4: the wheel with the right button held. Calls back with +1 or -1. */
export function rightWheel(wc: WebContents, turn: (dir: 1 | -1) => void): void {
  let last = 0;
  wc.on('input-event', (_e, input) => {
    if (input.type !== 'mouseWheel' || !settings.get<boolean>('gestures.rightWheel')) return;
    const m = input as Electron.InputEvent & { deltaY?: number };
    if (!m.modifiers?.includes('rightbuttondown') || !m.deltaY || Date.now() - last < 150) return;
    last = Date.now();
    turn(m.deltaY < 0 ? 1 : -1);
  });
}
