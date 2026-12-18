'use strict';
// Sayfa ile program arasındaki dar köprü: yalnız aşağıdaki işler yapılabilir.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('murekkepApi', {
  loadAll: () => ipcRenderer.invoke('data:load'),
  saveNote: (note) => ipcRenderer.invoke('note:save', note),
  deleteNoteForever: (id) => ipcRenderer.invoke('note:deleteForever', id),
  saveMeta: (meta) => ipcRenderer.invoke('meta:save', meta),
  saveAsset: (ext, data) => ipcRenderer.invoke('asset:save', ext, data),
  openFile: (kind) => ipcRenderer.invoke('file:open', kind),
  saveFile: (name, kind, data) => ipcRenderer.invoke('file:save', name, kind, data),
  createBackup: () => ipcRenderer.invoke('backup:create'),
  readBackup: () => ipcRenderer.invoke('backup:read'),
  applyBackup: () => ipcRenderer.invoke('backup:apply'),
  onFlush: (fn) => {
    ipcRenderer.removeAllListeners('app:flush');
    ipcRenderer.on('app:flush', async () => {
      try {
        await fn();
      } finally {
        ipcRenderer.send('app:flushed');
      }
    });
  },
});
