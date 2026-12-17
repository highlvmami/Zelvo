import type { WebContents } from 'electron';
import { settings } from './settings-service';

// E2: fills the empty, visible fields of a form with the user's own details, only when asked.
const FIELDS: [string, string, string][] = [
  // key, autocomplete values, name / id / placeholder pattern
  ['email', 'email', 'e-?mail|e-?posta'],
  ['firstName', 'given-name', 'first.?name|fname|^ad$|adiniz|adınız'],
  ['lastName', 'family-name', 'last.?name|lname|surname|soyad'],
  ['phone', 'tel tel-national', 'phone|mobile|^tel|telefon|gsm'],
  ['zip', 'postal-code', 'zip|postal|posta.?kodu'],
  ['city', 'address-level2', 'city|town|şehir|sehir|^il$'],
  ['country', 'country country-name', 'country|ülke|ulke'],
  ['address', 'street-address address-line1', 'address|street|adres'],
];

export async function fillForm(wc: WebContents): Promise<number> {
  const values = Object.fromEntries(FIELDS.map(([k]) => [k, settings.get<string>('autofill.' + k)]));
  const code = `(() => {
    const values = ${JSON.stringify(values)}, fields = ${JSON.stringify(FIELDS)};
    let n = 0;
    for (const el of document.querySelectorAll('input, textarea, select')) {
      if (el.offsetParent === null || el.disabled || el.readOnly || el.value && el.tagName !== 'SELECT') continue;
      if (el.tagName === 'INPUT' && !['text', 'email', 'tel', 'search', ''].includes(el.getAttribute('type') || '')) continue;
      const auto = (el.autocomplete || '').split(' ').pop();
      const names = [el.name, el.id, el.placeholder, el.labels && el.labels[0] && el.labels[0].textContent.trim()].filter(Boolean);
      let hit = fields.find(f => f[1].split(' ').includes(auto));
      if (!hit) hit = fields.find(f => names.some(s => new RegExp(f[2], 'i').test(s)));
      // A single "name" box takes both parts.
      let v = hit ? values[hit[0]] : auto === 'name' || names.some(s => /^(full.?name|name|ad.?soyad)$/i.test(s)) ? (values.firstName + ' ' + values.lastName).trim() : '';
      if (!v && (el.type === 'email' || el.type === 'tel')) v = values[el.type === 'email' ? 'email' : 'phone'];
      if (!v) continue;
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find(o => o.text.trim().toLocaleLowerCase('tr') === v.toLocaleLowerCase('tr'));
        if (!o || el.value === o.value) continue;
        v = o.value;
      }
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      n++;
    }
    return n;
  })()`;
  return (await wc.executeJavaScriptInIsolatedWorld(1021, [{ code }]).catch(() => 0)) as number;
}
