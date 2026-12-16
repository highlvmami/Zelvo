import { api, boot, onSettings, settings, lang, $, esc } from './common';

// L2: first run setup.
interface Source { id: string; browser: string; name: string }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let step = 0;
let sources: Source[] = [];
let message = '';

const choice = (key: string, value: string, label: string) =>
  `<button class="btn${settings[key] === value ? ' on' : ''}" data-set="${key}" data-v="${value}">${esc(label)}</button>`;

const steps: (() => string)[] = [
  () => `<h1>${T("Zelvo'ya hoş geldin", 'Welcome to Zelvo')}</h1><p>${T('Birkaç kısa adımda ayarlayalım. Hepsi sonradan Ayarlar’dan değiştirilebilir.', 'Let’s set it up in a few short steps. You can change everything later in Settings.')}</p>
    <div class="opts">${choice('general.language', 'tr', 'Türkçe')}${choice('general.language', 'en', 'English')}</div>`,
  () => `<h1>${T('Görünüm', 'Appearance')}</h1><p>${T('Temayı seç.', 'Pick a theme.')}</p>
    <div class="opts">${choice('appearance.theme', 'system', T('Sisteme uy', 'Follow system'))}${choice('appearance.theme', 'light', T('Açık', 'Light'))}${choice('appearance.theme', 'dark', T('Koyu', 'Dark'))}</div>
    <p style="margin-top:16px">${T('Aramalar doğrudan Google’da yapılır.', 'Searches go straight to Google.')}</p>`,
  () => `<h1>${T('Verilerini taşı', 'Bring your data')}</h1><p>${T('Yer imleri ve geçmiş bu bilgisayardan okunur; şifreler aktarılmaz.', 'Bookmarks and history are read from this PC; passwords are not imported.')}</p>
    ${sources.length ? sources.map(s => `<div class="src"><span>${esc(s.browser)} · ${esc(s.name)}</span><button class="btn" data-imp="${esc(s.id)}">${T('Aktar', 'Import')}</button></div>`).join('') : `<p>${T('Aktarılacak başka tarayıcı bulunamadı.', 'No other browser found to import from.')}</p>`}`,
  () => `<h1>${T('Varsayılan tarayıcı', 'Default browser')}</h1><p>${T('Windows bu seçimi programların kendi yapmasına izin vermez. Düğmeye basınca ayar sayfası açılır; orada “Varsayılan olarak ayarla”ya tıkla.', 'Windows does not let programs make this choice themselves. The button opens the settings page; click “Set default” there.')}</p>
    <button class="btn" id="def">${T('Varsayılan yap', 'Make default')}</button>`,
];

function render(): void {
  document.title = T('Kurulum', 'Setup');
  $('#step').innerHTML = steps[step]() + `<div class="msg">${esc(message)}</div>`;
  $('#dots').innerHTML = steps.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('');
  $('#prev').textContent = T('Geri', 'Back');
  $('#prev').hidden = step === 0;
  $('#skip').textContent = T('Atla', 'Skip');
  $('#skip').hidden = step === steps.length - 1;
  $('#next').textContent = step === steps.length - 1 ? T('Başla', 'Start browsing') : T('İleri', 'Next');
}

const done = () => location.replace('zelvo://newtab/');

document.addEventListener('click', async e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  if (b.dataset.set) {
    await api.invoke('settings.set', b.dataset.set, b.dataset.v);
  } else if (b.dataset.imp) {
    b.disabled = true;
    const r = await api.invoke<{ bookmarks: number; history: number; error?: string }>('import.run', b.dataset.imp, { bookmarks: true, history: true });
    message = T(`${r.bookmarks} yer imi, ${r.history} geçmiş kaydı aktarıldı.`, `${r.bookmarks} bookmarks and ${r.history} history entries imported.`)
      + (r.error ? T(' Bazıları okunamadı; o tarayıcıyı kapatıp tekrar dene.', ' Some could not be read; close that browser and try again.') : '');
    render();
  } else if (b.id === 'def') {
    await api.invoke('default.make');
  } else if (b.id === 'skip') done();
  else if (b.id === 'prev' || b.id === 'next') {
    if (b.id === 'next' && step === steps.length - 1) return done();
    step += b.id === 'next' ? 1 : -1;
    message = '';
    render();
  }
});

onSettings(render);
(async () => {
  await boot();
  render();
  sources = await api.invoke<Source[]>('import.sources');
  render();
})();
