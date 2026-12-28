const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  getState: () => ipcRenderer.invoke('get-state'),
  feedFile: (file) => ipcRenderer.invoke('feed-file', file),
  returnFile: (id) => ipcRenderer.invoke('return-file', id),
  digestFile: (id) => ipcRenderer.invoke('digest-file', id),
  openStomach: () => ipcRenderer.send('open-stomach'),
  onStateUpdate: (cb) => {
    const sub = ipcRenderer.on('state-update', (_, st) => cb(st))
    return () => sub.remove()
  },
  sendAction: (action) => ipcRenderer.send('pet-interaction', action),
  setIgnoreMouseEvents: (ignore, options) => ipcRenderer.send('set-ignore-mouse-events', ignore, options)
})
