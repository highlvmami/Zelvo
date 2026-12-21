import { api, boot, onSettings, settings, lang, $, esc } from './common';
import { icon } from '../shared/icons';

// E3 reader mode. The extracted article is rebuilt through a strict allow-list: no scripts,
// no event handlers, no styles, no iframes; only http(s) links and images survive.
interface Article { title: string; byline: string; site: string; html: string; url: string; lang: string; minutes: number }

const ALLOWED = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'EM', 'STRONG', 'B', 'I', 'U', 'S', 'SUB', 'SUP',
  'BR', 'HR', 'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'DL', 'DT', 'DD', 'MARK', 'SMALL', 'Q', 'CITE', 'TIME', 'ABBR', 'KBD', 'DEL', 'INS']);
const UNWRAP = new Set(['DIV', 'SPAN', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'CENTER', 'FONT', 'PICTURE', 'LABEL']);

function clean(html: string): DocumentFragment {
  const src = new DOMParser().parseFromString(html, 'text/html').body;
  const out = document.createDocumentFragment();
  const walk = (from: Node, to: Node) => {
    for (const n of [...from.childNodes]) {
      if (n.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(n.textContent ?? ''));
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const el = n as Element;
      if (UNWRAP.has(el.tagName)) {
        walk(el, to);
        if (el.tagName === 'DIV' || el.tagName === 'SECTION') to.appendChild(document.createTextNode('\n'));
        continue;
      }
      if (!ALLOWED.has(el.tagName)) continue;
      const copy = document.createElement(el.tagName.toLowerCase());
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') ?? '';
        if (/^https?:/i.test(href)) copy.setAttribute('href', href);
      } else if (el.tagName === 'IMG') {
        const s = el.getAttribute('src') ?? '';
        if (!/^https?:/i.test(s)) continue;
        copy.setAttribute('src', s);
        copy.setAttribute('alt', el.getAttribute('alt') ?? '');
        copy.setAttribute('loading', 'lazy');
        copy.setAttribute('referrerpolicy', 'no-referrer');
      } else if ((el.tagName === 'TD' || el.tagName === 'TH') && el.getAttribute('colspan')) {
        copy.setAttribute('colspan', String(Math.min(20, Number(el.getAttribute('colspan')) || 1)));
      }
      walk(el, copy);
      if (el.tagName !== 'IMG' && el.tagName !== 'BR' && el.tagName !== 'HR' && !copy.textContent?.trim() && !copy.querySelector('img')) continue;
      to.appendChild(copy);
    }
  };
  walk(src, out);
  return out;
}

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let url = new URLSearchParams(location.search).get('url') ?? '';

function applyLook(): void {
  const theme = String(settings['reader.theme'] ?? 'auto');
  document.body.className = `f-${settings['reader.font'] ?? 'serif'}` + (theme !== 'auto' ? ` t-${theme}` : '');
  document.body.style.setProperty('--r-size', `${settings['reader.size'] ?? 19}px`);
  document.body.style.setProperty('--r-width', `${settings['reader.width'] ?? 720}px`);
  document.body.style.setProperty('--r-line', String((Number(settings['reader.lineHeight']) || 170) / 100));
  $('#orig').innerHTML = `${icon('back')} ${esc(T('Orijinal sayfa', 'Original page'))}`;
  $('#font').textContent = { serif: T('Tırnaklı', 'Serif'), sans: T('Tırnaksız', 'Sans'), mono: T('Eş aralıklı', 'Mono') }[String(settings['reader.font'] ?? 'serif')] ?? '';
  $('#theme').textContent = { auto: T('Tema', 'Theme'), light: T('Açık', 'Light'), sepia: T('Sepya', 'Sepia'), dark: T('Koyu', 'Dark') }[theme] ?? '';
}

const cycle = (key: string, values: string[]) => {
  const cur = String(settings[key]);
  api.invoke('settings.set', key, values[(values.indexOf(cur) + 1) % values.length]);
};
$('#font').addEventListener('click', () => cycle('reader.font', ['serif', 'sans', 'mono']));
$('#theme').addEventListener('click', () => cycle('reader.theme', ['auto', 'light', 'sepia', 'dark']));
$('#smaller').addEventListener('click', () => api.invoke('settings.set', 'reader.size', Math.max(14, Number(settings['reader.size'] ?? 19) - 1)));
$('#bigger').addEventListener('click', () => api.invoke('settings.set', 'reader.size', Math.min(30, Number(settings['reader.size'] ?? 19) + 1)));
$('#orig').addEventListener('click', () => {
  if (history.length > 1) history.back();
  else if (url) api.invoke('nav.open', url, false);
});

onSettings(applyLook);
(async () => {
  await boot();
  const a = await api.invoke<Article | null>('reader.get', new URLSearchParams(location.search).get('id') ?? '');
  if (!a) {
    $('#art h1').textContent = T('İçerik artık yok', 'Content no longer available');
    $('#art .meta').textContent = T('Orijinal sayfaya dönüp okuma modunu yeniden açın (Alt+R).', 'Go back to the original page and open reader mode again (Alt+R).');
    return;
  }
  url = a.url;
  document.title = a.title;
  if (a.lang) document.documentElement.lang = a.lang;
  $('#art .site').textContent = a.site;
  $('#art h1').textContent = a.title;
  $('#art .meta').textContent = [a.byline, T(`${a.minutes} dk okuma`, `${a.minutes} min read`)].filter(Boolean).join(' · ');
  const content = $('#content');
  content.appendChild(clean(a.html));
  // Drop a duplicated title at the top of the body.
  const first = content.querySelector('h1');
  if (first && first.textContent?.trim() === a.title.trim()) first.remove();
})();
