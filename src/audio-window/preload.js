const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bellAudio', {
  onPlay: fn => ipcRenderer.on('bell-audio-play', (e, id, url, volume) => fn(id, url, volume)),
  onStop: fn => ipcRenderer.on('bell-audio-stop', () => fn()),
  onVolume: fn => ipcRenderer.on('bell-audio-volume', (e, volume) => fn(volume)),
  done: (id, error) => ipcRenderer.send('bell-audio-done', id, error)
});
