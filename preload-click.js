const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('clickAPI', {
  sendInteraction: (type) => ipcRenderer.send('pet-interaction', { type })
})
