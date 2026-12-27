import type { WebContents } from 'electron';

let last = 0;

/**
 * Runs Zelvo's own script in a page, apart from the page's scripts, even while the page is still loading.
 * webContents.executeJavaScriptInIsolatedWorld waits until loading ends: on a slow page that is late, and the
 * script may then land in the next page. Undefined when the page is gone or does not answer.
 */
export function runNow(wc: WebContents, world: number, code: string): Promise<unknown> {
  if (wc.isDestroyed()) return Promise.resolve(undefined);
  const channel = 'zelvo:done:' + ++last;
  return new Promise(done => {
    const end = (value?: unknown) => {
      clearTimeout(timer);
      if (!wc.isDestroyed()) wc.ipc.removeAllListeners(channel);
      done(value);
    };
    const timer = setTimeout(end, 8000);
    wc.ipc.once(channel, (_e, value: unknown) => end(value));
    wc.send('zelvo:world', world, code, channel);
  });
}
