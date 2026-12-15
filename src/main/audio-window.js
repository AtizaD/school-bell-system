const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, ipcMain } = require('electron');

// Hidden window that only plays bells, so the visible window can close or reload freely.
class AudioWindowEngine {
  constructor() {
    this.window = null;
    this.ready = null;
    this.pending = new Map();
    this.nextId = 0;
    ipcMain.on('bell-audio-done', (event, id, error) => {
      if (this.window && event.sender === this.window.webContents) this.settle(id, error);
    });
  }

  ensureWindow() {
    if (this.window && !this.window.isDestroyed()) return this.ready;
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: path.join(__dirname, '../audio-window/preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required'
      }
    });
    const lost = () => {
      if (this.window !== win) return;
      this.window = null;
      this.failAll('audio window stopped');
      if (!win.isDestroyed()) win.destroy();
    };
    win.webContents.on('render-process-gone', lost);
    win.on('closed', lost);
    this.window = win;
    this.ready = win.loadFile(path.join(__dirname, '../audio-window/player.html'));
    return this.ready;
  }

  settle(id, error) {
    const waiting = this.pending.get(id);
    if (!waiting) return;
    this.pending.delete(id);
    if (error) waiting.reject(new Error(error));
    else waiting.resolve();
  }

  failAll(reason) {
    for (const id of [...this.pending.keys()]) this.settle(id, reason);
  }

  async play(filePath, volume) {
    await this.ensureWindow();
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.window.webContents.send('bell-audio-play', id, pathToFileURL(filePath).href, volume / 100);
    });
  }

  async stop() {
    if (this.window && !this.window.isDestroyed()) this.window.webContents.send('bell-audio-stop');
    for (const id of [...this.pending.keys()]) this.settle(id); // cancelled, not failed
  }

  setVolume(volume) {
    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send('bell-audio-volume', volume / 100);
    }
  }
}

module.exports = AudioWindowEngine;
