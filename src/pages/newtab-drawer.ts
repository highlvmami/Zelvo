import { api, settings, esc, $ } from './common';
import { icon } from '../shared/icons';
import { CARDS, moveCard, parseCards } from '../shared/newtab';
import { PRESETS } from '../shared/presets';
import { SETTINGS_BY_KEY } from '../shared/settings';

// The "Customize" drawer: the look of the new tab page and the browser, changed while looking at it.
const T = (tr: string, en: string) => (settings['general.language'] === 'en' ? en : tr);
const SECTIONS: [string, string, string[]][] = [
  ['Arka plan', 'Background', ['background.enabled', 'background.source', '@gallery', 'background.color', 'background.color2', 'background.angle', 'background.blur', 'background.dim', 'background.brightness', 'background.fit', 'background.rotate']],
  ['Yerleşim', 'Layout', ['newtab.simple', 'newtab.position', 'newtab.greeting', 'newtab.logoSize', 'newtab.searchWidth', 'newtab.searchShape', 'newtab.modePicker', 'newtab.note']],
  ['Hızlı erişim kutuları', 'Quick access tiles', ['newtab.showTiles', 'newtab.tileSize', 'newtab.tileShape', 'newtab.tileTitles', 'newtab.tileColumns']],
  ['Kartlar', 'Cards', ['@cards', 'newtab.cardOpacity', 'newtab.cardWidth', 'newtab.cardRows']],
  ['Renkler', 'Colours', ['appearance.theme', 'appearance.accent', 'appearance.customColors', 'appearance.colorFrame', 'appearance.colorTab', 'appearance.colorPanel', 'appearance.colorText']],
  ['Tarayıcı görünümü', 'Browser look', ['appearance.tabShape', 'appearance.glass', 'appearance.roundedCorners', 'appearance.font', 'appearance.iconSize', 'appearance.uiScale', 'appearance.compact', 'background.behindUI', 'appearance.uiOpacity', 'appearance.animations']],
];
let gallery: { id: string; url: string }[] = [];
const openSections = new Set([0]);

function applies(key: string): boolean {
  const src = settings['background.source'];
  if (key === 'background.color') return src === 'color' || src === 'gradient';
  if (key === 'background.color2' || key === 'background.angle') return src === 'gradient';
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
  else c = `<input type="text" ${k} maxlength="200" value="${esc(String(v ?? ''))}" />`;
  return `<label class="dr"><span>${esc((en ? d.en : d.tr).label)}</span>${c}</label>`;
}

function galleryHtml(): string {
  const src = String(settings['background.source']);
  if (settings['background.enabled'] === false || (src !== 'builtin' && src !== 'custom')) return '';
  const add = src === 'custom' ? `<button data-bgadd title="${T('Resim ekle', 'Add a picture')}">${icon('plus', 20)}</button>` : '';
  return `<div class="dg">${gallery.map(b => `<button data-bg="${esc(b.id)}" class="${settings['background.' + src] === b.id ? 'sel' : ''}" style="background-image:url('${esc(b.url)}')" title="${esc(b.id)}"></button>`).join('')}${add}</div>`;
}

function cardsHtml(): string {
  const list = parseCards(settings['newtab.cards']);
  return [...list, ...Object.keys(CARDS).filter(c => !list.includes(c))].map(c => {
    const i = list.indexOf(c);
    return `<div class="dr"><label><input type="checkbox" data-cardon="${c}" ${i >= 0 ? 'checked' : ''} /> ${esc(T(...CARDS[c]))}</label><span><button class="btn ghost" data-up="${c}" title="${T('Öne al', 'Move earlier')}" ${i < 1 ? 'disabled' : ''}>↑</button><button class="btn ghost" data-down="${c}" title="${T('Sona al', 'Move later')}" ${i < 0 || i === list.length - 1 ? 'disabled' : ''}>↓</button></span></div>`;
  }).join('');
}

function render(): void {
  $('#dr-title').textContent = T('Özelleştir', 'Customize');
  $('#dr-body').innerHTML = `<div class="dp">${PRESETS.map((p, i) => `<button class="chip" data-preset="${i}"><i style="background:${p[3]}"></i>${esc(T(p[0], p[1]))}</button>`).join('')}</div>`
    + SECTIONS.map(([tr, en, keys], i) => `<details data-sec="${i}" ${openSections.has(i) ? 'open' : ''}><summary>${esc(T(tr, en))}</summary>${keys.map(k => (k === '@gallery' ? galleryHtml() : k === '@cards' ? cardsHtml() : control(k))).join('')}</details>`).join('')
    + `<button class="btn ghost" id="dr-reset">${T('Ana ekranı varsayılana döndür', 'Reset the new tab page')}</button>`;
}

async function loadGallery(): Promise<void> {
  gallery = await api.invoke(settings['background.source'] === 'custom' ? 'bg.custom' : 'bg.builtin');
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
    await loadGallery();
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
      const list = parseCards(settings['newtab.cards']).filter(c => c !== card);
      await set('newtab.cards', (el.checked ? [...list, card] : list).join('|'));
      return render();
    }
    const key = el.dataset.key;
    if (!key || el.type === 'range' || el.type === 'color') return;
    await set(key, el.type === 'checkbox' ? el.checked : el.value);
    if (key === 'background.source') await loadGallery();
    if (el.type !== 'text') render();
  });
  dr.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.bg) await set('background.' + settings['background.source'], d.bg);
    else if (d.bgadd !== undefined) {
      await api.invoke('bg.add');
      await loadGallery();
    } else if (d.up || d.down) await set('newtab.cards', moveCard(parseCards(settings['newtab.cards']), (d.up || d.down)!, d.up ? -1 : 1).join('|'));
    else if (d.preset) {
      const p = PRESETS[Number(d.preset)];
      await set('appearance.customColors', false);
      await set('appearance.theme', p[2]);
      await set('appearance.accent', p[3]);
      await set('appearance.animations', p[4]);
    } else if (b.id === 'dr-reset') {
      if (!confirm(T('Ana ekranın tüm görünüm ayarları varsayılana dönsün mü? Kutuların ve yapılacaklar listen silinmez.', 'Reset every look setting of the new tab page? Your tiles and to-do list stay.'))) return;
      // The user's own pictures stay in the gallery.
      for (const [key, def] of SETTINGS_BY_KEY) if (/^(newtab|background)\./.test(key) && key !== 'background.custom') await set(key, def.default as string | number | boolean);
      await loadGallery();
    } else return;
    render();
  });
}
