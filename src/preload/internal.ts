import { contextBridge, ipcRenderer } from 'electron';
import { watchForms } from './forms';

// This preload is attached to every tab, but the API is only exposed on Zelvo's own pages.
// The main process re-checks the sender frame URL for every call.
if (location.protocol === 'zelvo:') {
  contextBridge.exposeInMainWorld('zelvo', {
    invoke: (method: string, ...args: unknown[]) => ipcRenderer.invoke('internal', method, ...args),
    on: (cb: (name: string, payload: unknown) => void) => {
      ipcRenderer.on('internal:event', (_e, name: string, payload: unknown) => cb(name, payload));
    },
  });
}

if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') watchForms();
