const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (callback) => ipcRenderer.on(channel, (_event, data) => callback(data));

contextBridge.exposeInMainWorld('bridge', {
  getSettings: () => ipcRenderer.invoke('settings'),
  needPlow: () => ipcRenderer.send('need-plow'),
  collected: (amount) => ipcRenderer.send('collected', amount),
  onSettings: on('settings'),
  onScene: on('scene'),
  onCursor: on('cursor'),
  onClear: on('clear'),
  onPlow: on('plow'),
});
