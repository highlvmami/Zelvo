import { api, boot, onSettings, onEvent, lang, $, esc } from './common';

interface State { phone: { url: string; qr: string } | null; sync: { address: string; code: string } | null; inbox: { kind: 'text' | 'file'; value: string; at: number }[]; folder: string }
interface Result { ok: boolean; bookmarks?: number; notes?: number }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let state: State = { phone: null, sync: null, inbox: [], folder: '' };

function render(): void {
  document.title = $('#h').textContent = T('Cihazlarla paylaş', 'Share with devices');
  $('#h-phone').textContent = T('Telefondan bilgisayara', 'Phone to computer');
  $('#phone-info').textContent = T(`Telefon aynı Wi-Fi ağında olmalı. QR kodu okut, bağlantı ya da dosya gönder. Dosyalar ${state.folder} klasörüne gelir. Bağlantı şifresizdir (HTTP): yalnızca güvendiğin ağda kullan. Windows güvenlik duvarı sorarsa “özel ağlar” için izin ver.`, `The phone must be on the same Wi-Fi. Scan the code, then send a link or a file. Files arrive in ${state.folder}. The connection is not encrypted (HTTP): use it only on a network you trust. Allow “private networks” if Windows Firewall asks.`);
  $('#phone').textContent = state.phone ? T('Durdur', 'Stop') : T('Almaya başla', 'Start receiving');
  $('#qr').innerHTML = state.phone?.qr ?? '';
  $('#url').textContent = state.phone?.url ?? '';
  $('#inbox').innerHTML = state.inbox.map((r, i) => `<div class="i"><span>${esc(r.value)}</span>${r.kind === 'text' && /^https?:\/\/\S+$/.test(r.value) ? `<a class="btn" href="${esc(r.value)}">${T('Aç', 'Open')}</a>` : ''}${r.kind === 'text' ? `<button class="btn ghost" data-copy="${i}">${T('Kopyala', 'Copy')}</button>` : ''}</div>`).join('');
  $('#h-sync').textContent = T('İki bilgisayar arasında eşitleme', 'Sync two computers');
  $('#sync-info').textContent = T('Yer imleri ve notlar iki tarafta birleştirilir; aktarım uçtan uca şifrelidir. Bir bilgisayarda “Kod oluştur” de, diğerinde adresi ve kodu yaz. Silinenler eşitlenmez.', 'Bookmarks and notes are merged on both sides, end-to-end encrypted. Press “Create code” on one computer and type the address and code on the other. Deletions are not synced.');
  $('#sync').textContent = state.sync ? T('Vazgeç', 'Cancel') : T('Kod oluştur', 'Create code');
  $('#pair').innerHTML = state.sync ? `${T('Adres', 'Address')}: <code>${esc(state.sync.address)}</code><br>${T('Kod', 'Code')}: <code>${esc(state.sync.code)}</code>` : '';
  $('#connect').textContent = T('Bağlan', 'Connect');
  $('#h-file').textContent = T('Farklı ağdaysa: şifreli dosya', 'Different networks: encrypted file');
  $('#file-info').textContent = T('En az 8 karakterlik bir parola belirle, dosyayı diğer bilgisayara taşı ve aynı parolayla içe aktar.', 'Choose a password of 8+ characters, move the file to the other computer and import it with the same password.');
  $<HTMLInputElement>('#password').placeholder = T('Dosya parolası', 'File password');
  $('#export').textContent = T('Dışa aktar…', 'Export…');
  $('#import').textContent = T('İçe aktar…', 'Import…');
}

const result = (r: Result) => ($('#msg').textContent = r.ok ? T(`Eşitlendi: ${r.bookmarks} yeni yer imi, ${r.notes} not alındı.`, `Synced: ${r.bookmarks} new bookmarks, ${r.notes} notes received.`) : T('Olmadı. Adresi ve kodu (parolayı) kontrol et.', 'That did not work. Check the address and the code or password.'));

async function load(): Promise<void> {
  state = await api.invoke<State>('share.state');
  render();
}

$('#phone').addEventListener('click', () => api.invoke(state.phone ? 'share.stopPhone' : 'share.startPhone'));
$('#sync').addEventListener('click', () => api.invoke(state.sync ? 'share.stopSync' : 'share.startSync'));
$('#join').addEventListener('submit', async e => {
  e.preventDefault();
  result(await api.invoke<Result>('share.connect', $<HTMLInputElement>('#address').value, $<HTMLInputElement>('#code').value));
});
for (const what of ['export', 'import']) $('#' + what).addEventListener('click', async () => {
  const password = $<HTMLInputElement>('#password').value;
  if (password.length < 8) return void ($('#msg').textContent = T('Parola en az 8 karakter olmalı.', 'Use at least 8 characters.'));
  const r = await api.invoke<Result | null>('share.' + what, password);
  if (!r) return;
  if (what === 'export') $('#msg').textContent = T('Dosya kaydedildi.', 'File saved.');
  else result(r);
});
$('#inbox').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-copy]');
  if (b) navigator.clipboard.writeText(state.inbox[Number(b.dataset.copy)].value);
});
onSettings(render);
onEvent(name => {
  if (name === 'share') load();
});
(async () => {
  await boot();
  await load();
})();
