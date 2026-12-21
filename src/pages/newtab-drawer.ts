import { PACKS } from '../shared/packs';
import { api, settings, esc, $, onEvent } from './common';
import { icon } from '../shared/icons';
import { CARDS, moveCard, currentPage, pagePatch, parsePages } from '../shared/newtab';
import { parseMap } from '../shared/looks';
import { play } from '../ui/sounds';
import { PRESETS } from '../shared/presets';
import { SETTINGS_BY_KEY } from '../shared/settings';

// The "Customize" drawer: the look of the new tab page and the browser, changed while looking at it.
const T = (tr: string, en: string) => (settings['general.language'] === 'en' ? en : tr);
const SECTIONS: [string, string, string[]][] = [
  ['Temalarım', 'My themes', ['@themes', 'theme.schedule', '@schedule', '@spaces']],
  ['Arka plan', 'Background', ['background.enabled', 'background.source', '@gallery', 'background.color', 'background.color2', 'background.angle', 'background.blur', 'background.dim', 'background.brightness', 'background.fit', 'background.rotate', 'background.slideSeconds', '@folder', 'background.autoColor', 'background.effect', 'background.effectSpeed']],
  ['Yerleşim', 'Layout', ['newtab.simple', 'newtab.position', 'newtab.greeting', 'newtab.logoSize', 'newtab.searchWidth', 'newtab.searchShape', 'newtab.modePicker', 'newtab.note']],
  ['Yazı', 'Text', ['newtab.font', 'newtab.textSize', 'newtab.ownText', 'newtab.textColor']],
  ['Ana ekran sayfaları', 'New tab pages', ['@pages']],
  ['Hızlı erişim kutuları', 'Quick access tiles', ['newtab.showTiles', 'newtab.tileSize', 'newtab.tileShape', 'newtab.tileTitles', 'newtab.tileColumns']],
  ['Kartlar', 'Cards', ['@cards', 'newtab.cardOpacity', 'newtab.cardWidth', 'newtab.cardRows']],
  ['Adres çubuğu ve sekmeler', 'Address bar and tabs', ['@toolbar', 'appearance.toolbarPos', 'appearance.omniboxWidth', 'appearance.tabHeight', 'appearance.tabGap', 'appearance.tabEffect', 'appearance.tabAnim', 'appearance.iconSet']],
  ['Renkler', 'Colours', ['appearance.theme', 'appearance.accent', 'appearance.customColors', 'appearance.colorFrame', 'appearance.colorTab', 'appearance.colorPanel', 'appearance.colorText']],
  ['Tarayıcı görünümü', 'Browser look', ['appearance.tabShape', 'appearance.glass', 'appearance.roundedCorners', 'appearance.font', 'appearance.iconSize', 'appearance.uiScale', 'appearance.compact', 'background.behindUI', 'appearance.uiOpacity', 'appearance.animations']],
  ['Sesler', 'Sounds', ['appearance.sounds', 'appearance.soundPack', 'appearance.soundVolume', 'appearance.soundTabs', 'appearance.soundClick', '@soundtest']],
  ['Kendi CSS kodun', 'Your own CSS', ['appearance.customCssOn', '@css']],
  ['Paylaş', 'Share', ['@share']],
];
let looks: { id: string; name: string; accent: string; frame: string; on: boolean }[] = [];
let spaces: string[] = [];
let gallery: { id: string; url: string }[] = [];
const openSections = new Set([0]);

function applies(key: string): boolean {
  const src = settings['background.source'];
  if (key === 'background.color') return src === 'color' || src === 'gradient';
  if (key === 'background.color2' || key === 'background.angle') return src === 'gradient';
  if (key === 'background.slideSeconds') return settings['background.rotate'] === 'slide';
  if (key === 'background.fit' || key === 'background.rotate') return src === 'builtin' || src === 'custom';
  return true;
}

function control(key: string): string {
  const d = SETTINGS_BY_KEY.get(key)!;
  if (!applies(key) || (d.dependsOn && settings[d.dependsOn] === false)) return '';
  const en = settings['general.language'] === 'en';
  const v = settings[key];
  const k = `data-key="${esc(key)}"`;
  let c = '';
  if (d.type === 'boolean') c = `<input type="checkbox" ${k} ${v ? 'checked' : ''} />`;
  else if (d.type === 'select') c = `<select ${k}>${d.options!.map(o => `<option value="${esc(o.value)}" ${o.value === v ? 'selected' : ''}>${esc(en ? o.en : o.tr)}</option>`).join('')}</select>`;
  else if (d.type === 'range') c = `<span class="rg"><input type="range" ${k} min="${d.min}" max="${d.max}" step="${d.step ?? 1}" value="${Number(v)}" /><output>${Number(v)}${esc(d.unit ?? '')}</output></span>`;
  else if (d.type === 'color') c = `<input type="color" ${k} value="${esc(String(v))}" />`;
  else c = `<input type="${/From$/.test(key) ? 'time' : 'text'}" ${k} maxlength="200" value="${esc(String(v ?? ''))}" />`;
  return `<label class="dr"><span>${esc((en ? d.en : d.tr).label)}</span>${c}</label>`;
}

function galleryHtml(): string {
  const src = String(settings['background.source']);
  if (settings['background.enabled'] === false || (src !== 'builtin' && src !== 'custom')) return '';
  const add = src === 'custom' ? `<button data-bgadd title="${T('Resim ekle', 'Add a picture')}">${icon('plus', 20)}</button>` : '';
  return `<div class="dg">${gallery.map(b => `<button data-bg="${esc(b.id)}" class="${settings['background.' + src] === b.id ? 'sel' : ''}" style="background-image:url('${esc(b.url)}')" title="${esc(b.id)}"></button>`).join('')}${add}</div>`;
}

const lookOptions = (cur: unknown) => `<option value="">${T('— Değiştirme —', '— Keep as is —')}</option>` + looks.map(l => `<option value="${esc(l.id)}" ${l.id === cur ? 'selected' : ''}>${esc(l.name)}</option>`).join('');

/** K1: saved themes; K3: day and night; K4: one per workspace. */
function themesHtml(): string {
  return `<div class="dnote">${T('Şu anki renkler, arka plan, sekme ve yazı ayarları tek tıkla kaydedilir.', 'Saves the colours, background, tab and text settings that are on now.')}</div>`
    + `<div class="dthemes">${looks.map(l => `<span class="chip${l.on ? ' on' : ''}"><i style="background:${esc(l.accent)}"></i><button class="lnk" data-look="${esc(l.id)}" title="${T('Uygula', 'Apply')}">${esc(l.name)}</button><button class="icon-btn" data-lookrm="${esc(l.id)}" title="${T('Sil', 'Delete')}">${icon('close', 11)}</button></span>`).join('') || `<span class="dnote">${T('Henüz kayıtlı tema yok.', 'No saved themes yet.')}</span>`}</div>`
    + `<form class="drow" data-form="look"><input type="text" maxlength="40" placeholder="${T('Tema adı (ör. Gece mavisi)', 'Theme name (e.g. Night blue)')}" /><button class="btn">${T('Kaydet', 'Save')}</button></form>`;
}
function scheduleHtml(): string {
  if (settings['theme.schedule'] !== true) return '';
  return `<label class="dr"><span>${T('Gündüz teması', 'Day theme')}</span><select data-key="theme.day">${lookOptions(settings['theme.day'])}</select></label>`
    + control('theme.dayFrom')
    + `<label class="dr"><span>${T('Gece teması', 'Night theme')}</span><select data-key="theme.night">${lookOptions(settings['theme.night'])}</select></label>`
    + control('theme.nightFrom');
}
function spacesHtml(): string {
  if (!spaces.length) return `<div class="dnote">${T('Çalışma alanı açınca her alana ayrı tema seçebilirsin.', 'Once you use workspaces you can pick a theme for each.')}</div>`;
  const map = parseMap(settings['theme.spaces']);
  return `<div class="dnote">${T('Alana geçince teması açılır; alan teması gündüz/gece temasından önce gelir.', 'Switching to a workspace puts its theme on; it comes before the day/night theme.')}</div>`
    + spaces.map(s => `<label class="dr"><span>${esc(s)}</span><select data-space="${esc(s)}">${lookOptions(map[s])}</select></label>`).join('');
}

/** K6: more new tab pages, each with its own tiles and cards. */
function pagesHtml(): string {
  const pages = parsePages(settings['newtab.pages']);
  return `<div class="dnote">${T('Her sayfanın kendi kutuları ve kartları olur. Sayfalar arama kutusunun altında görünür.', 'Each page has its own tiles and cards. The pages show under the search box.')}</div>`
    + pages.map(p => `<div class="drow"><input type="text" maxlength="24" data-pagename="${esc(p.id)}" value="${esc(p.name)}" /><button class="btn ghost" data-pagerm="${esc(p.id)}">${T('Sil', 'Delete')}</button></div>`).join('')
    + (pages.length < 8 ? `<form class="drow" data-form="page"><input type="text" maxlength="24" placeholder="${T('Yeni sayfa (ör. Okul, Oyun)', 'New page (e.g. School, Games)')}" /><button class="btn">${T('Ekle', 'Add')}</button></form>` : '');
}

function cssHtml(): string {
  return `<textarea class="css" id="dr-css" spellcheck="false" maxlength="20000" placeholder="#tabs .tab { border-radius: 0; }">${esc(String(settings['appearance.customCss'] || ''))}</textarea>`
    + `<div class="drow"><button class="btn" data-savecss>${T("CSS'i kaydet ve uygula", 'Save and apply the CSS')}</button></div>`
    + `<div class="dnote">${T("Yalnızca tarayıcının çerçevesine (sekmeler, adres çubuğu, kenar çubuğu) uygulanır, sitelere değil. İnternetten dosya yükleyen kurallar (@import, url) yok sayılır. Bir şey bozulursa Ctrl+Alt+Shift+C kapatır.", 'Applies only to the browser frame (tabs, address bar, sidebar), not to sites. Rules that load files from the internet (@import, url) are ignored. Ctrl+Alt+Shift+C turns it off if something breaks.')}</div>`;
}

function cardsHtml(): string {
  const list = currentPage(settings).cards.split('|').filter(Boolean);
  return [...list, ...Object.keys(CARDS).filter(c => !list.includes(c))].map(c => {
    const i = list.indexOf(c);
    return `<div class="dr"><label><input type="checkbox" data-cardon="${c}" ${i >= 0 ? 'checked' : ''} /> ${esc(T(...CARDS[c]))}</label><span><button class="btn ghost" data-up="${c}" title="${T('Öne al', 'Move earlier')}" ${i < 1 ? 'disabled' : ''}>↑</button><button class="btn ghost" data-down="${c}" title="${T('Sona al', 'Move later')}" ${i < 0 || i === list.length - 1 ? 'disabled' : ''}>↓</button></span></div>`;
  }).join('');
}

function render(): void {
  $('#dr-title').textContent = T('Özelleştir', 'Customize');
  $('#dr-body').innerHTML = `<div class="dp">${PRESETS.map((p, i) => `<button class="chip" data-preset="${i}"><i style="background:${p[3]}"></i>${esc(T(p[0], p[1]))}</button>`).join('')}</div>`
    + `<div class="packs"><b>${T('Hazır düzen', 'Ready layout')}</b>${PACKS.map(p => `<button class="btn" data-pack="${p.id}" title="${esc(T(p.trDesc, p.enDesc))}">${esc(T(p.tr, p.en))}</button>`).join('')}</div>`
    + SECTIONS.map(([tr, en, keys], i) => `<details data-sec="${i}" ${openSections.has(i) ? 'open' : ''}><summary>${esc(T(tr, en))}</summary>${keys.map(k => (SPECIAL[k] ? SPECIAL[k]() : control(k))).join('')}</details>`).join('')
    + `<button class="btn ghost" id="dr-reset">${T('Her şeyi varsayılana döndür', 'Reset all personalisation')}</button>`;
}

const SPECIAL: Record<string, () => string> = {
  '@folder': () => (settings['background.source'] === 'builtin' || settings['background.source'] === 'custom' ? `<div class="drow"><button class="btn ghost" id="bg-folder">${T('Klasörden slayt gösterisi kur', 'Slideshow from a folder')}</button></div>` : ''),
  '@gallery': galleryHtml, '@cards': cardsHtml, '@themes': themesHtml, '@schedule': scheduleHtml, '@spaces': spacesHtml, '@pages': pagesHtml, '@css': cssHtml,
  '@toolbar': () => `<div class="drow"><button class="btn ghost" data-toolbar>${T('Araç çubuğunu sürükleyerek düzenle', 'Arrange the toolbar by dragging')}</button></div>`,
  '@soundtest': () => (settings['appearance.sounds'] ? `<div class="drow"><button class="btn ghost" data-sound="open">${T('Sekme sesini dinle', 'Play tab sound')}</button><button class="btn ghost" data-sound="done">${T('İndirme sesini dinle', 'Play download sound')}</button></div>` : ''),
  '@share': () => `<div class="dnote">${T('Renkler, arka plan resmi, kartlar, sayfalar, yazı ve sekme ayarları tek .zelvo-theme dosyasına yazılır. Kutuların ve gezdiğin siteler dosyaya girmez.', 'Colours, the background picture, cards, pages, text and tab settings go into one .zelvo-theme file. Your tiles and the sites you visit are left out.')}</div><div class="drow"><button class="btn" data-export>${T('Görünümü dosyaya kaydet', 'Save the look to a file')}</button><button class="btn ghost" data-import>${T('Dosyadan al', 'Load from a file')}</button></div>`,
};

async function loadLooks(): Promise<void> {
  const r = await api.invoke<{ looks: typeof looks; spaces: string[] }>('themes.list');
  looks = r.looks;
  spaces = r.spaces;
}

async function loadGallery(): Promise<void> {
  gallery = await api.invoke(settings['background.source'] === 'custom' ? 'bg.custom' : 'bg.builtin');
}

async function setMany(values: Record<string, string | number | boolean>): Promise<void> {
  await api.invoke('settings.setMany', values);
  Object.assign(settings, values);
}

/** Also sets the local copy, so the drawer can be drawn again before the change event arrives. */
async function set(key: string, value: string | number | boolean): Promise<void> {
  await api.invoke('settings.set', key, value);
  settings[key] = value;
}

export function initDrawer(): void {
  const dr = $('#drawer');
  const btn = $('#customize');
  btn.innerHTML = `${icon('edit', 15)} <span>${T('Özelleştir', 'Customize')}</span>`;
  btn.hidden = false;
  $('#dr-close').innerHTML = icon('close', 16);
  const close = () => {
    dr.hidden = true;
  };
  btn.addEventListener('click', async () => {
    await Promise.all([loadGallery(), loadLooks()]);
    render();
    dr.hidden = false;
  });
  $('#dr-close').addEventListener('click', close);
  addEventListener('keydown', e => e.key === 'Escape' && close());
  dr.addEventListener('toggle', e => {
    const s = e.target as HTMLDetailsElement;
    if (s.open) openSections.add(Number(s.dataset.sec));
    else if (s.isConnected) openSections.delete(Number(s.dataset.sec));
  }, true);
  // Sliders and colours show their effect while they move; the drawer itself stays as it is.
  dr.addEventListener('input', e => {
    const el = e.target as HTMLInputElement;
    const key = el.dataset.key;
    if (!key || (el.type !== 'range' && el.type !== 'color')) return;
    set(key, el.type === 'range' ? Number(el.value) : el.value);
    const out = el.parentElement!.querySelector('output');
    if (out) out.textContent = el.value + (SETTINGS_BY_KEY.get(key)!.unit ?? '');
  });
  dr.addEventListener('change', async e => {
    const el = e.target as HTMLInputElement;
    const card = el.dataset.cardon;
    if (card) {
      const list = currentPage(settings).cards.split('|').filter(c => c && c !== card);
      await setMany(pagePatch(settings, { cards: el.checked ? [...list, card] : list }));
      return render();
    }
    if (el.dataset.space !== undefined) {
      const map = parseMap(settings['theme.spaces']);
      if (el.value) map[el.dataset.space] = el.value;
      else delete map[el.dataset.space];
      return void set('theme.spaces', JSON.stringify(map));
    }
    if (el.dataset.pagename) {
      const pages = parsePages(settings['newtab.pages']).map(p => (p.id === el.dataset.pagename ? { ...p, name: el.value.trim() || p.name } : p));
      return void set('newtab.pages', JSON.stringify(pages));
    }
    const key = el.dataset.key;
    if (!key || el.type === 'range' || el.type === 'color') return;
    await set(key, el.type === 'checkbox' ? el.checked : el.value);
    if (key === 'background.source') await loadGallery();
    if (el.type !== 'text') render();
  });
  dr.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const input = f.querySelector('input')!;
    const name = input.value.trim();
    if (!name) return;
    if (f.dataset.form === 'look') {
      await api.invoke('themes.save', name);
      await loadLooks();
    } else if (f.dataset.form === 'page') {
      const id = Math.random().toString(36).slice(2, 10);
      await setMany({ 'newtab.pages': JSON.stringify([...parsePages(settings['newtab.pages']), { id, name: name.slice(0, 24), cards: '', sizes: {} }]), 'newtab.page': id });
    }
    render();
  });
  // Saved themes and workspaces change in other windows too.
  onEvent(async name => {
    if (name !== 'themes' || dr.hidden) return;
    await loadLooks();
    render();
  });
  dr.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.bg) await set('background.' + settings['background.source'], d.bg);
    else if (d.look) {
      await api.invoke('themes.apply', d.look);
      await loadLooks();
    } else if (d.lookrm) {
      await api.invoke('themes.remove', d.lookrm);
      await loadLooks();
    } else if (d.pagerm) {
      if (!confirm(T('Sayfa silinsin mi? Kutuları ana sayfaya taşınır.', 'Delete the page? Its tiles move to the home page.'))) return;
      await api.invoke('tiles.dropPage', d.pagerm);
      await setMany({ 'newtab.pages': JSON.stringify(parsePages(settings['newtab.pages']).filter(p => p.id !== d.pagerm)), 'newtab.page': settings['newtab.page'] === d.pagerm ? '' : String(settings['newtab.page']) });
    } else if (d.toolbar !== undefined) return void api.invoke('toolbar.customize');
    else if (d.sound) return play(d.sound as 'open' | 'done', String(settings['appearance.soundPack'] || 'soft'), Number(settings['appearance.soundVolume'] ?? 50));
    else if (d.savecss !== undefined) {
      await setMany({ 'appearance.customCss': $<HTMLTextAreaElement>('#dr-css').value.slice(0, 20000), 'appearance.customCssOn': true });
    } else if (d.export !== undefined) return void api.invoke('theme.export');
    else if (d.import !== undefined) {
      await api.invoke('theme.import');
      await Promise.all([loadGallery(), loadLooks()]);
    }
    else if (d.bgadd !== undefined) {
      await api.invoke('bg.add');
      await loadGallery();
    } else if (d.up || d.down) await setMany(pagePatch(settings, { cards: moveCard(currentPage(settings).cards.split('|').filter(Boolean), (d.up || d.down)!, d.up ? -1 : 1) }));
    else if (d.preset) {
      const p = PRESETS[Number(d.preset)];
      await set('appearance.customColors', false);
      await set('appearance.theme', p[2]);
      await set('appearance.accent', p[3]);
      await set('appearance.animations', p[4]);
    } else if (b.dataset.pack) {
      await api.invoke('look.pack', b.dataset.pack);
      Object.assign(settings, await api.invoke('settings.all'));
      await loadGallery();
    } else if (b.id === 'bg-folder') {
      const n = await api.invoke<number>('bg.addFolder');
      if (n) {
        Object.assign(settings, await api.invoke('settings.all'));
        await loadGallery();
      }
    } else if (b.id === 'dr-reset') {
      if (!confirm(T('Tüm kişiselleştirme (ana ekran, arka plan, renkler, sekmeler, adres çubuğu, sesler, CSS) varsayılana dönsün mü? Kayıtlı temaların, sayfaların, kutuların ve listelerin silinmez.', 'Reset all personalisation (new tab, background, colours, tabs, address bar, sounds, CSS)? Saved themes, pages, tiles and lists stay.'))) return;
      await api.invoke('look.reset');
      Object.assign(settings, await api.invoke('settings.all'));
      await Promise.all([loadGallery(), loadLooks()]);
    } else return;
    render();
  });
}
