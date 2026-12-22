/** A5: the "new message" page of a web mail service for a mailto: link; empty when the link is not one. */
export function composeUrl(link: string, service: string): string {
  const m = /^mailto:([^?#]*)(?:\?([^#]*))?/i.exec(link);
  if (!m) return '';
  const text = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  const f: Record<string, string> = { to: text(m[1]) };
  for (const part of (m[2] ?? '').split('&')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const key = part.slice(0, i).toLowerCase();
    const value = text(part.slice(i + 1)); // "+" is a plus here, not a space
    if (key === 'to') f.to = [f.to, value].filter(Boolean).join(',');
    else if (['cc', 'bcc', 'subject', 'body'].includes(key)) f[key] = value;
  }
  const make = (base: string, names: Record<string, string>) => {
    const u = new URL(base);
    for (const [from, to] of Object.entries(names)) if (f[from]) u.searchParams.set(to, f[from]);
    return u.href;
  };
  if (service === 'outlook') return make('https://outlook.live.com/mail/0/deeplink/compose', { to: 'to', cc: 'cc', bcc: 'bcc', subject: 'subject', body: 'body' });
  if (service === 'yahoo') return make('https://compose.mail.yahoo.com/', { to: 'to', cc: 'cc', bcc: 'bcc', subject: 'subject', body: 'body' });
  return make('https://mail.google.com/mail/?view=cm&fs=1', { to: 'to', cc: 'cc', bcc: 'bcc', subject: 'su', body: 'body' });
}
