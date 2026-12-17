const KINDS: [string, string, RegExp][] = [
  ['Görseller', 'Pictures', /\.(png|jpe?g|gif|webp|svg|bmp|heic|avif)$/i],
  ['Videolar', 'Videos', /\.(mp4|mkv|webm|mov|avi|m4v)$/i],
  ['Müzik', 'Music', /\.(mp3|wav|flac|m4a|ogg|aac)$/i],
  ['Belgeler', 'Documents', /\.(pdf|docx?|xlsx?|pptx?|odt|txt|md|csv|epub)$/i],
  ['Arşivler', 'Archives', /\.(zip|rar|7z|tar|gz|iso)$/i],
  ['Programlar', 'Programs', /\.(exe|msi|apk|bat|msix)$/i],
];

/** D3: the sub-folder for a file, or '' when it fits none. */
export function downloadFolder(name: string, tr: boolean): string {
  const k = KINDS.find(x => x[2].test(name));
  return k ? k[tr ? 0 : 1] : '';
}
