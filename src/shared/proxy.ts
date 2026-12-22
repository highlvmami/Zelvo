export interface ProxyRules { mode: 'system' | 'direct' | 'fixed_servers'; proxyRules?: string; proxyBypassRules?: string }

/** "host:port", with http://, https://, socks4:// or socks5:// before it; empty when it is not an address. */
export function proxyServer(input: string): string {
  const m = /^(?:(https?|socks[45]):\/\/)?([a-z0-9.-]+|\[[0-9a-f:]+\]):(\d{1,5})\/?$/i.exec(input.trim());
  if (!m || Number(m[3]) < 1 || Number(m[3]) > 65535) return '';
  return `${(m[1] ?? 'http').toLowerCase()}://${m[2]}:${Number(m[3])}`;
}

/**
 * With a wrong address nothing is let through ("own" was asked for, so going around it would be a surprise):
 * port 9 of this computer answers no one.
 */
export function proxyFor(mode: string, server: string, bypass: string): ProxyRules {
  if (mode === 'direct') return { mode: 'direct' };
  if (mode !== 'own') return { mode: 'system' };
  const list = bypass.split(/[,;\s]+/).filter(x => /^[a-z0-9.*:[\]/-]+$/i.test(x));
  return { mode: 'fixed_servers', proxyRules: proxyServer(server) || 'http://127.0.0.1:9', proxyBypassRules: list.join(';') };
}
