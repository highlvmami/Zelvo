import { contextBridge, ipcRenderer } from 'electron';

const CHANNELS = ['ui:tabs', 'ui:event', 'ui:focus-address', 'ui:find', 'ui:find-result', 'ui:pane', 'ui:fullscreen', 'ui:window-fullscreen', 'ui:update', 'ui:downloads', 'ui:download-started', 'ui:bookmarks', 'ui:group-rename', 'ui:customize', 'ui:command', 'ui:lock', 'ui:toast', 'ui:download-done', 'ui:qr', 'ui:focus', 'ui:panel-toggle', 'ui:player', 'ui:tab-rename', 'ui:tab-note', 'ui:record'];

contextBridge.exposeInMainWorld('zelvoUI', {
  invoke: (method: string, ...args: unknown[]) => ipcRenderer.invoke('ui', method, ...args),
  on: (channel: string, cb: (...args: unknown[]) => void) => {
    if (!CHANNELS.includes(channel)) return;
    ipcRenderer.on(channel, (_e, ...args) => cb(...args));
  },
});
