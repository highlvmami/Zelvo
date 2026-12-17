const enc = (s: string) => encodeURIComponent(s).replace(/-/g, '%2D');

/** C7: an address that scrolls to the selected words (text fragment). Long selections keep only both ends. */
export function textLink(url: string, selection: string): string {
  const words = selection.trim().split(/\s+/);
  if (!words[0]) return url;
  const base = url.split('#')[0];
  if (words.length <= 10) return `${base}#:~:text=${enc(words.join(' '))}`;
  return `${base}#:~:text=${enc(words.slice(0, 5).join(' '))},${enc(words.slice(-5).join(' '))}`;
}
