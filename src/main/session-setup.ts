import { app, dialog, BrowserWindow, type Session } from 'electron';
import { settings } from './settings-service';
import { downloads } from './downloads';
import { handleProtocol } from './protocol';
import { originOf } from '../shared/url';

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

// Decisions remembered for this run. Persistent per-site permissions arrive with D4.
const decisions = new Map<string, boolean>();

export function setupSession(ses: Session): void {
  ses.setUserAgent(cleanUserAgent(ses.getUserAgent()));
  handleProtocol(ses);
  downloads.attach(ses);

  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    const h = details.requestHeaders;
    if (settings.get<boolean>('privacy.doNotTrack')) h['DNT'] = '1';
    if (settings.get<boolean>('privacy.gpc')) h['Sec-GPC'] = '1';
    cb({ requestHeaders: h });
  });

  ses.setPermissionCheckHandler((_wc, permission, origin) => {
    if (ALWAYS_ALLOW.has(permission)) return true;
    if (origin.startsWith('zelvo://')) return true;
    return decisions.get(origin + '|' + permission) === true;
  });

  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (ALWAYS_ALLOW.has(permission)) return callback(true);
    const origin = originOf(details.requestingUrl || wc.getURL());
    if (!ASKABLE.has(permission) || !settings.get<boolean>('privacy.askPermissions') || !origin) return callback(false);
    const key = origin + '|' + permission;
    if (decisions.has(key)) return callback(decisions.get(key)!);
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
      checkboxLabel: lang === 'tr' ? 'Bu oturum boyunca hatırla' : 'Remember for this session',
      checkboxChecked: true,
    };
    const r = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    const allow = r.response === 0;
    if (r.checkboxChecked) decisions.set(key, allow);
    callback(allow);
  });

  // Never let pages attach <webview> or similar privileged guests.
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', e => e.preventDefault());
  });
}
