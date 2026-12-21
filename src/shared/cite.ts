// C3: an APA 7 reference for a web page, from what the page says about itself.
export interface PageMeta { url: string; title: string; site: string; authors: string[]; date: string; accessed: number }

const MONTHS = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** "Ayşe Nur Yılmaz" → "Yılmaz, A. N."; a single word or an already inverted name is kept. */
export function apaName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim();
  if (!n || n.includes(',')) return n;
  const parts = n.split(' ');
  if (parts.length < 2) return n;
  const last = parts.pop()!;
  return `${last}, ${parts.map(p => p[0].toLocaleUpperCase('tr') + '.').join(' ')}`;
}

function apaDate(iso: string, lang: 'tr' | 'en'): string {
  const m = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?/.exec(iso.trim());
  if (!m) return lang === 'tr' ? 't.y.' : 'n.d.';
  const month = m[2] ? MONTHS[lang][Number(m[2]) - 1] : '';
  if (!month) return m[1];
  const day = m[3] ? Number(m[3]) : 0;
  if (lang === 'tr') return `${m[1]}, ${day ? day + ' ' : ''}${month}`;
  return `${m[1]}, ${month}${day ? ' ' + day : ''}`;
}

const sentence = (s: string) => (/[.?!]$/.test(s) ? s : s + '.');

export function apaReference(p: PageMeta, lang: 'tr' | 'en'): string {
  // An organisation given as the author is not turned inside out.
  const names = p.authors.map(a => a.trim()).filter(Boolean).slice(0, 20).map(a => (a.toLocaleLowerCase('tr') === p.site.toLocaleLowerCase('tr') ? a : apaName(a)));
  const amp = lang === 'tr' ? 've' : '&';
  const authors = names.length > 1 ? `${names.slice(0, -1).join(', ')}, ${amp} ${names[names.length - 1]}` : names[0] ?? '';
  const date = `(${apaDate(p.date, lang)}).`;
  const title = sentence(p.title.trim() || p.url);
  const site = p.site && !names.includes(p.site) ? sentence(p.site) : '';
  return [authors ? `${sentence(authors)} ${date} ${title}` : `${title} ${date}`, site, p.url].filter(Boolean).join(' ');
}
