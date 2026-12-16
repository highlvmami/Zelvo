/** A board as Markdown, cards in reading order (top to bottom, left to right). */
export function boardToMarkdown(name: string, cards: { text: string; url: string; title: string; x: number; y: number }[]): string {
  const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
  const esc = (s: string) => s.replace(/[[\]]/g, '\\$&');
  const parts = sorted.map(c => {
    const link = c.url ? `[${esc(c.title || c.url)}](<${c.url}>)` : '';
    return [link ? `## ${link}` : '', c.text.trim()].filter(Boolean).join('\n\n');
  });
  return [`# ${name}`, ...parts.filter(Boolean)].join('\n\n') + '\n';
}
