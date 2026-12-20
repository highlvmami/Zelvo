import { api, boot, onSettings, onEvent, lang, $, esc } from './common';
import { icon } from '../shared/icons';

interface Row { id: string; site: string; username: string; note: string; weak: boolean; reused: boolean }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let state = { exists: false, unlocked: false };
let list: Row[] = [];
let editing = '';
const input = (id: string) => $<HTMLInputElement>('#' + id);

function render(): void {
  document.title = $('#h').textContent = T('Şifreler', 'Passwords');
  $('#info').textContent = T('Şifreler bu bilgisayarda ana parolanla şifrelenerek (AES-256-GCM) saklanır. Ana parolayı unutursan kurtarma yolu yoktur. Bir siteyi doldurmak için sayfadayken Menü → Araçlar → “Şifreyi doldur”.', 'Passwords are stored on this computer, encrypted with your master password (AES-256-GCM). There is no way to recover a forgotten master password. To sign in, use Menu → Tools → “Fill password” on the page.');
  $('#gate').hidden = state.unlocked;
  $('#vault').hidden = !state.unlocked;
  $('#lock').hidden = !state.unlocked;
  $('#lock').textContent = T('Kilitle', 'Lock');
  input('master').placeholder = state.exists ? T('Ana parola', 'Master password') : T('Yeni ana parola (en az 8 karakter)', 'New master password (8+ characters)');
  input('master2').placeholder = T('Ana parola (tekrar)', 'Repeat master password');
  input('master2').hidden = state.exists;
  $('#enter').textContent = state.exists ? T('Kilidi aç', 'Unlock') : T('Kasayı oluştur', 'Create vault');
  input('site').placeholder = T('Site (örnek.com)', 'Site (example.com)');
  input('username').placeholder = T('Kullanıcı adı veya e-posta', 'User name or e-mail');
  input('password').placeholder = editing ? T('Şifre (boşsa değişmez)', 'Password (empty keeps the old one)') : T('Şifre', 'Password');
  input('note').placeholder = T('Not (isteğe bağlı)', 'Note (optional)');
  $('#import').textContent = T('CSV dosyasından içe aktar (Chrome, Edge, Firefox)', 'Import from CSV (Chrome, Edge, Firefox)');
  $('#gen').textContent = T('Güçlü şifre üret', 'Generate');
  $('#save').textContent = editing ? T('Güncelle', 'Update') : T('Ekle', 'Add');
  $('#cancel').textContent = T('Vazgeç', 'Cancel');
  $('#cancel').hidden = !editing;
  const shown = onlyProblems ? list.filter(e => e.weak || e.reused) : list;
  $('#list').innerHTML = healthHtml() + (shown.length ? shown.map(e => `<div class="card e" data-id="${esc(e.id)}"><div class="m"><b>${esc(e.site)}</b><div class="k">${esc(e.username)}${e.note ? ' · ' + esc(e.note) : ''}</div>${e.weak || e.reused ? `<div class="warn">⚠ ${[e.weak ? T('Zayıf şifre', 'Weak password') : '', e.reused ? T('Başka kayıtta da kullanılıyor', 'Used on another entry') : ''].filter(Boolean).join(' · ')}</div>` : ''}<code></code></div>
    <button class="btn" data-a="copy">${T('Şifreyi kopyala', 'Copy password')}</button><button class="btn ghost" data-a="show">${T('Göster', 'Show')}</button><button class="btn ghost" data-a="edit">${T('Düzenle', 'Edit')}</button><button class="btn ghost danger" data-a="remove" title="${T('Sil', 'Delete')}">${icon('trash')}</button></div>`).join('') : `<div class="empty">${T('Kayıtlı şifre yok.', 'No saved passwords.')}</div>`);
}

// E2: a short health report above the list.
let onlyProblems = false;
function healthHtml(): string {
  if (!list.length) return '';
  const weak = list.filter(e => e.weak).length;
  const reused = list.filter(e => e.reused).length;
  const bad = list.filter(e => e.weak || e.reused).length;
  const score = Math.round(((list.length - bad) / list.length) * 100);
  return `<div class="card" style="padding:12px 16px;margin-bottom:12px;display:flex;gap:16px;align-items:center;flex-wrap:wrap"><b>${T('Şifre sağlığı', 'Password health')}: %${score}</b><span>${list.length} ${T('kayıt', 'entries')}</span><span>${weak} ${T('zayıf', 'weak')}</span><span>${reused} ${T('tekrar eden', 'reused')}</span>${bad ? `<button class="btn ${onlyProblems ? '' : 'ghost'}" data-a="problems">${onlyProblems ? T('Hepsini göster', 'Show all') : T('Sorunlu olanları göster', 'Show problems only')}</button>` : ''}</div>`;
}

async function load(): Promise<void> {
  state = await api.invoke('vault.state');
  list = state.unlocked ? await api.invoke<Row[]>('vault.list') : [];
  if (!state.unlocked) reset();
  render();
}

function reset(): void {
  editing = '';
  $<HTMLFormElement>('#edit').reset();
  input('password').type = 'password';
}

$('#gate').addEventListener('submit', async e => {
  e.preventDefault();
  const master = input('master').value;
  if (!state.exists && (master.length < 8 || master !== input('master2').value)) {
    $('#msg').textContent = T('Parola en az 8 karakter olmalı ve iki alan aynı olmalı.', 'Use at least 8 characters and type it twice.');
    return;
  }
  const ok = await api.invoke<boolean>(state.exists ? 'vault.unlock' : 'vault.create', master);
  $<HTMLFormElement>('#gate').reset();
  $('#msg').textContent = ok ? '' : T('Parola yanlış. Birkaç saniye sonra tekrar dene.', 'Wrong password. Try again in a few seconds.');
  await load();
});
$('#edit').addEventListener('submit', async e => {
  e.preventDefault();
  await api.invoke('vault.put', { id: editing, site: input('site').value, username: input('username').value, password: input('password').value, note: input('note').value });
  reset();
  await load();
});
$('#import').addEventListener('click', () => input('file').click());
$('#file').addEventListener('change', async () => {
  const f = input('file').files?.[0];
  input('file').value = '';
  if (!f || f.size > 5_000_000) return;
  const r = await api.invoke<{ added: number; skipped: number } | null>('vault.importCsv', await f.text());
  $('#msg').textContent = !r || (!r.added && !r.skipped) ? T('Bu dosyada şifre bulunamadı.', 'No passwords found in this file.')
    : T(`${r.added} şifre eklendi, ${r.skipped} zaten vardı. CSV dosyasını şimdi sil: içinde şifreler açık yazılı.`, `Added ${r.added}, ${r.skipped} were already there. Delete the CSV file now: it holds the passwords in plain text.`);
  await load();
});
$('#gen').addEventListener('click', async () => {
  input('password').value = await api.invoke<string>('vault.generate');
  input('password').type = 'text';
});
$('#cancel').addEventListener('click', () => {
  reset();
  render();
});
$('#lock').addEventListener('click', () => api.invoke('vault.lock'));
$('#list').addEventListener('click', async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (!b) return;
  if (b.dataset.a === 'problems') {
    onlyProblems = !onlyProblems;
    return render();
  }
  const card = b.closest<HTMLElement>('[data-id]')!;
  const id = card.dataset.id!;
  const row = list.find(x => x.id === id)!;
  if (b.dataset.a === 'copy') $('#msg').textContent = (await api.invoke<boolean>('vault.copy', id)) ? T('Kopyalandı; pano 30 saniye sonra temizlenir.', 'Copied; the clipboard is cleared in 30 seconds.') : '';
  else if (b.dataset.a === 'show') {
    const code = card.querySelector('code')!;
    code.textContent = code.textContent ? '' : await api.invoke<string>('vault.password', id);
  } else if (b.dataset.a === 'edit') {
    reset();
    editing = id;
    input('site').value = row.site;
    input('username').value = row.username;
    input('note').value = row.note;
    render();
    scrollTo(0, 0);
  } else if (confirm(T(`${row.site} kaydı silinsin mi?`, `Delete the entry for ${row.site}?`))) {
    await api.invoke('vault.remove', id);
    await load();
  }
});
onSettings(render);
onEvent(name => {
  if (name === 'vault') load();
});
(async () => {
  await boot();
  await load();
})();
