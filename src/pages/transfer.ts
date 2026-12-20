import { api, boot, onSettings, lang, $, esc } from './common';

// H2: moving to another computer, step by step. The work is done by the backup that settings already offer.
interface F { file: string; tr: string; en: string; default: boolean }
let files: F[] = [];
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);

function render(): void {
  document.title = $('#h').textContent = T('Başka bilgisayara taşı', 'Move to another computer');
  $('#t1').textContent = T('Bu bilgisayarda yedek al', 'Back up on this computer');
  $('#p1').textContent = T('Taşımak istediklerini seç. Kilit ekranı parolası yedeğe girmez. Dosyayı bir USB belleğe ya da bulut klasörüne kaydet.', 'Pick what to move. The lock screen password is never included. Save the file to a USB stick or a cloud folder.');
  $('#chips').innerHTML = files.map(f => `<label><input type="checkbox" data-f="${esc(f.file)}" ${f.default ? 'checked' : ''} /> ${esc(lang === 'tr' ? f.tr : f.en)}</label>`).join('');
  $('#export').textContent = T('Yedek dosyası oluştur', 'Create the backup file');
  $('#t2').textContent = T('Yeni bilgisayara Zelvo\'yu kur', 'Install Zelvo on the new computer');
  $('#p2').textContent = T('Zelvo\'yu GitHub sürümler sayfasından indirip kur, aç. Yedek dosyasını o bilgisayara kopyala.', 'Download Zelvo from the GitHub releases page, install and open it. Copy the backup file to that computer.');
  $('#t3').textContent = T('Yeni bilgisayarda yedeği yükle', 'Restore the backup on the new computer');
  $('#p3').textContent = T('Bu sayfayı yeni bilgisayarda da aç (Araçlar → Başka bilgisayara taşı), yedek dosyasını seç. Zelvo yeniden başlar ve verilerin gelir.', 'Open this page on the new computer (Tools → Move to another computer) and pick the backup file. Zelvo restarts with your data.');
  $('#import').textContent = T('Yedek dosyasını seç ve yükle', 'Pick the backup file and restore');
}

$('#export').addEventListener('click', async () => {
  const picked = [...document.querySelectorAll<HTMLInputElement>('input[data-f]:checked')].map(x => x.dataset.f);
  $('#m1').textContent = (await api.invoke<boolean>('backup.export', picked)) ? T('Yedek kaydedildi. Şimdi 2. adıma geç.', 'Backup saved. Go on to step 2.') : '';
});
$('#import').addEventListener('click', async () => {
  const r = await api.invoke<{ ok: boolean; error?: string }>('backup.import');
  if (r?.error) $('#m3').textContent = T('Bu dosya bir Zelvo yedeği değil.', 'This file is not a Zelvo backup.');
});
onSettings(render);
(async () => {
  files = await api.invoke<F[]>('backup.files');
  await boot();
  render();
})();
