import { api, boot, onSettings, settings, lang, L, $ } from './common';
import { startGame } from './game';

const p = new URLSearchParams(location.search);
const codeRaw = p.get('code') ?? '';
const code = Number(codeRaw);
const url = p.get('url') ?? '';
const offline = code === -106 || code === -21;
const isFocus = codeRaw === 'focus';
const isDanger = codeRaw === 'danger';
let game = false;
const isLocked = codeRaw === 'sitelock';

onSettings(async () => {
  const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
  $('#url').textContent = url;
  if (isFocus) {
    $('#title').textContent = T('Odak modunda bu site engellendi', 'This site is blocked in focus mode');
    const st = await api.invoke<{ on: boolean; until: number }>('focus.state');
    $('#code').textContent = st.until ? T(`Odak modu ${new Date(st.until).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })} saatinde biter.`, `Focus mode ends at ${new Date(st.until).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}.`) : '';
    $('#retry').textContent = T('Odak modunu bitir ve aç', 'End focus mode and open');
  } else if (isDanger) {
    $('#title').textContent = T('Tehlikeli site engellendi', 'Dangerous site blocked');
    $('#code').textContent = T('Bu adres zararlı yazılım veya oltalama listesinde. Şifre veya kart bilgisi girme.', 'This address is on a malware or phishing list. Do not enter passwords or card details.');
    $('#retry').textContent = T('Riski biliyorum, yine de aç', 'I understand the risk, open anyway');
    $('#retry').className = 'btn';
    Object.assign($('#code').style, { fontFamily: 'inherit', fontSize: '13px', wordBreak: 'normal' });
  } else if (isLocked) {
    $('#title').textContent = T('Bu site şifreli', 'This site is locked');
    $('#code').textContent = '';
    $('#pwbox').hidden = false;
    $<HTMLInputElement>('#pw').placeholder = T('Zelvo şifresi', 'Zelvo password');
    $('#retry').textContent = T('Aç', 'Open');
    $<HTMLInputElement>('#pw').focus();
  } else {
    $('#title').textContent = L(offline ? 'offline' : 'pageLoadFailed');
    $('#code').textContent = `${p.get('desc') ?? ''} (${code})`;
  }
  document.title = $('#title').textContent!;
  if (offline && settings['offline.game'] !== false && !game) {
    game = true;
    const cv = $<HTMLCanvasElement>('#game');
    cv.hidden = false;
    startGame(cv, lang === 'en' ? 'en' : 'tr');
  }
});
$('#pw').addEventListener('keydown', e => (e as KeyboardEvent).key === 'Enter' && $('#retry').click());
$('#retry').addEventListener('click', async () => {
  if (isLocked) {
    const r = await api.invoke<{ ok: boolean; wait?: number }>('sitelock.unlock', url, $<HTMLInputElement>('#pw').value);
    $<HTMLInputElement>('#pw').value = '';
    if (!r.ok) {
      $('#code').textContent = r.wait ? (lang === 'tr' ? `Çok fazla deneme. ${r.wait} sn bekleyin.` : `Too many attempts. Wait ${r.wait} s.`) : (lang === 'tr' ? 'Şifre yanlış.' : 'Wrong password.');
      return;
    }
  }
  if (isFocus) await api.invoke('focus.stop');
  if (isDanger) await api.invoke('safety.allow', url);
  else if (/^https?:|^file:/.test(url)) location.replace(url);
});
// Come back on our own when the connection returns.
window.addEventListener('online', () => {
  if (offline && /^https?:/.test(url)) setTimeout(() => location.replace(url), 800);
});
boot();
