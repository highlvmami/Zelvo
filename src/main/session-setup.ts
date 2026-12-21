import { extras } from './extras';
import { sitePrefs } from './siteprefs';
import { refilterGoogle, filtersFromSettings } from '../shared/search';
import { siteOf } from '../shared/thirdparty';
import type { WebContents } from 'electron';
import { watchDevices } from './prompts';
import { safety, watchCertificates } from './safety';
import { cleanUrl } from '../shared/cleanurl';
import { app, dialog, BrowserWindow, type Session } from 'electron';
import { settings } from './settings-service';
import { downloads } from './downloads';
import { handleProtocol } from './protocol';
import { originOf } from '../shared/url';
import { permissions } from './permissions';
import { adblock } from './adblock';
import { focus } from './focus';

/** A plain Chrome user agent: some sites (e.g. Google sign-in) refuse embedded-browser UAs. */
export function cleanUserAgent(ua: string): string {
  return ua.replace(/\s?Electron\/\S+/i, '').replace(/\s?zelvo\/\S+/i, '');
}

const ALWAYS_ALLOW = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'keyboardLock']);
const ASKABLE = new Set(['media', 'geolocation', 'notifications', 'clipboard-read', 'midi', 'midiSysex', 'display-capture', 'idle-detection']);

const PERM_LABEL: Record<string, { tr: string; en: string }> = {
  media: { tr: 'kamera / mikrofon kullanmak', en: 'use your camera / microphone' },
  geolocation: { tr: 'konumunu öğrenmek', en: 'know your location' },
  notifications: { tr: 'bildirim göstermek', en: 'show notifications' },
  'clipboard-read': { tr: 'panoyu okumak', en: 'read your clipboard' },
  midi: { tr: 'MIDI aygıtlarını kullanmak', en: 'use MIDI devices' },
  midiSysex: { tr: 'MIDI aygıtlarını kullanmak', en: 'use MIDI devices' },
  'display-capture': { tr: 'ekranını paylaşmak', en: 'share your screen' },
  'idle-detection': { tr: 'boşta olduğunu algılamak', en: 'detect when you are idle' },
};

let webviewGuard = false;

export function setupSession(ses: Session, opts: { ephemeral?: boolean } = {}): void {
  const eph = !!opts.ephemeral;
  ses.setUserAgent(cleanUserAgent(ses.getUserAgent()));
  handleProtocol(ses);
  downloads.attach(ses, !eph);

  ses.webRequest.onBeforeRequest((details, cb) => {
    if (details.resourceType === 'mainFrame' && focus.blocks(details.url)) {
      return cb({ redirectURL: 'zelvo://error/?' + new URLSearchParams({ code: 'focus', url: details.url }) });
    }
    if (details.resourceType === 'mainFrame' && extras.blocks(details.url)) {
      return cb({ redirectURL: 'zelvo://error/?' + new URLSearchParams({ code: 'sitelock', url: details.url }) });
    }
    if (details.resourceType === 'mainFrame' && details.method === 'GET') {
      const again = refilterGoogle(details.url, filtersFromSettings(settings.all()));
      if (again) return cb({ redirectURL: again });
    }
    if (details.resourceType === 'mainFrame' && details.method === 'GET' && settings.get<boolean>('privacy.cleanLinks')) {
      const clean = cleanUrl(details.url);
      if (clean !== details.url) return cb({ redirectURL: clean });
    }
    if (safety.blocks(details.url)) {
      return cb(details.resourceType === 'mainFrame' ? { redirectURL: 'zelvo://error/?' + new URLSearchParams({ code: 'danger', url: details.url }) } : { cancel: true });
    }
    const page = details.webContents && !details.webContents.isDestroyed() ? details.webContents.getURL() : '';
    cb({ cancel: adblock.check(details.url, page, details.resourceType, details.webContentsId) });
  });

  watchCertificates(ses);
  watchDevices(ses);

  /** I3: is this request for a different site than the page in the tab? */
  const thirdParty = (url: string, wc: WebContents | undefined, type: string): boolean => {
    if (type === 'mainFrame' || !wc || wc.isDestroyed() || !settings.get<boolean>('privacy.blockThirdCookies')) return false;
    try {
      const page = new URL(wc.getURL());
      return /^https?:$/.test(page.protocol) && siteOf(new URL(url).hostname) !== siteOf(page.hostname);
    } catch {
      return false;
    }
  };

  // I1/I2: scripts or images switched off for a site, through a policy header on its pages.
  ses.webRequest.onHeadersReceived((details, cb) => {
    const headers = details.responseHeaders ?? {};
    let changed = false;
    if (thirdParty(details.url, details.webContents, details.resourceType)) {
      for (const k of Object.keys(headers)) if (k.toLowerCase() === 'set-cookie') {
        delete headers[k];
        changed = true;
      }
    }
    if (details.resourceType === 'mainFrame') {
      const p = sitePrefs.get(details.url);
      const rules = [p.noJs ? "script-src 'none'" : '', p.noImages ? "img-src 'none'" : ''].filter(Boolean);
      if (rules.length) {
        headers['Content-Security-Policy'] = [...(headers['Content-Security-Policy'] ?? []), rules.join('; ')];
        changed = true;
      }
    }
    cb(changed ? { responseHeaders: headers } : {});
  });

  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    const h = details.requestHeaders;
    if (thirdParty(details.url, details.webContents, details.resourceType)) delete h['Cookie'];
    if (settings.get<boolean>('privacy.doNotTrack')) h['DNT'] = '1';
    if (settings.get<boolean>('privacy.gpc')) h['Sec-GPC'] = '1';
    cb({ requestHeaders: h });
  });

  ses.setPermissionCheckHandler((_wc, permission, origin) => {
    if (ALWAYS_ALLOW.has(permission)) return true;
    // H6: devices are only reachable after the user picks one in the chooser.
    if ((permission === 'usb' || permission === 'hid' || permission === 'serial') && origin.startsWith('https:')) return true;
    if (origin.startsWith('zelvo://')) return true;
    if (permission === 'display-capture' && origin.startsWith('file:')) return true;
    return permissions.get(origin, permission, eph) === true;
  });

  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (ALWAYS_ALLOW.has(permission)) return callback(true);
    // U3: only the browser's own window may record a tab, and only while a recording was started.
    if (permission === 'display-capture' && BrowserWindow.getAllWindows().some(w => w.webContents === wc)) return callback(true);
    const origin = originOf(details.requestingUrl || wc.getURL());
    if (!ASKABLE.has(permission) || !settings.get<boolean>('privacy.askPermissions') || !origin) return callback(false);
    const known = permissions.get(origin, permission, eph);
    if (known !== undefined) return callback(known);
    const lang = settings.get<string>('general.language') === 'en' ? 'en' : 'tr';
    const label = PERM_LABEL[permission]?.[lang] ?? permission;
    const win = BrowserWindow.fromWebContents(wc) ?? BrowserWindow.getAllWindows()[0];
    const opts = {
      type: 'question' as const,
      buttons: lang === 'tr' ? ['İzin ver', 'Engelle'] : ['Allow', 'Block'],
      defaultId: 1,
      cancelId: 1,
      title: 'Zelvo',
      message: lang === 'tr' ? `${origin} şunu istiyor: ${label}` : `${origin} wants to ${label}`,
      checkboxLabel: eph || !settings.get<boolean>('privacy.rememberPermissions')
        ? (lang === 'tr' ? 'Bu oturum boyunca hatırla' : 'Remember for this session')
        : (lang === 'tr' ? 'Bu site için hatırla' : 'Remember for this site'),
      checkboxChecked: true,
    };
    const r = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    const allow = r.response === 0;
    if (r.checkboxChecked) permissions.set(origin, permission, allow, eph);
    callback(allow);
  });

  // Never let pages attach <webview> or similar privileged guests.
  if (!webviewGuard) {
    webviewGuard = true;
    app.on('web-contents-created', (_e, contents) => {
      contents.on('will-attach-webview', e => e.preventDefault());
    });
  }
}
