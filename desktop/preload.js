// Secure bridge between the widget renderer and the main process.
// The renderer never touches Node or the network directly — it only sends these
// named intents and receives snapshot pushes.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('magenta', {
  onSnapshot: (cb) => ipcRenderer.on('snapshot', (_e, data) => cb(data)),
  triggerMoment: () => ipcRenderer.invoke('trigger-moment'),
  openApp: (path) => ipcRenderer.invoke('open-app', path),
  signIn: () => ipcRenderer.invoke('sign-in'),
  refresh: () => ipcRenderer.invoke('refresh'),
  hide: () => ipcRenderer.send('hide-widget'),
});
