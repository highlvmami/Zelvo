import { fold } from './fulltext.ts';

const norm = (s: string) => fold(s.toLocaleLowerCase('tr'));

/** Whether every word of the query occurs somewhere in the texts; Turkish letters match their plain forms. */
export function wordsIn(query: string, ...texts: (string | undefined)[]): boolean {
  const all = norm(texts.filter(Boolean).join('\n'));
  return norm(query).split(/\s+/).every(w => all.includes(w));
}
