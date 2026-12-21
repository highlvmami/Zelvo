import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('gate', {
  lang: () => ipcRenderer.invoke('gate:lang'),
  open: (password: string) => ipcRenderer.invoke('gate:open', password),
  recover: (code: string) => ipcRenderer.invoke('gate:recover', code),
  reset: () => ipcRenderer.invoke('gate:reset'),
});
