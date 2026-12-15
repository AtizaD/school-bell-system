const path = require('path');
const { app, BrowserWindow, Menu, Tray, Notification, nativeImage, dialog, shell } = require('electron');

const ICON = path.join(__dirname, '../renderer/assets/icons/icon.png');
const TRAY_ICON = path.join(__dirname, '../renderer/assets/icons/tray.png');
const REPO = 'https://github.com/AtizaD/school-bell-system';

// Everything the user sees outside the page: window, tray, menu and notices.
class Shell {
  constructor(actions) {
    this.actions = actions; // { isDevelopment, stopSound, importData, exportData, checkUpdates, nextBells }
    this.window = null;
    this.tray = null;
    this.quitting = false;
    this.autoLauncher = null;
    this.startsWithSystem = false;
  }

  getWindow = () => (this.window && !this.window.isDestroyed() ? this.window : null);

  send(channel, payload) {
    this.getWindow()?.webContents.send(channel, payload);
  }

  createWindow() {
    if (this.getWindow()) return this.show();
    this.window = new BrowserWindow({
      width: 1240,
      height: 820,
      minWidth: 960,
      minHeight: 640,
      show: false,
      backgroundColor: '#f4f3ee',
      // Our own title bar; Windows still draws its minimise, maximise and close buttons over it.
      titleBarStyle: 'hidden',
      ...(process.platform !== 'darwin' && { titleBarOverlay: { color: '#1f4d3a', symbolColor: '#e9f0ea', height: 40 } }),
      icon: nativeImage.createFromPath(ICON),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false
      }
    });
    this.window.setMenuBarVisibility(false); // shortcuts still work
    this.window.loadFile(path.join(__dirname, '../renderer/index.html'));
    this.window.once('ready-to-show', () => this.window.show());
    // Closing only hides: bells keep ringing from the tray.
    this.window.on('close', event => {
      if (this.quitting) return;
      event.preventDefault();
      this.window.hide();
    });
    this.window.on('closed', () => { this.window = null; });
  }

  show() {
    const window = this.getWindow();
    if (!window) return this.createWindow();
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  notify(title, body) {
    try {
      if (process.platform === 'win32' && this.tray) this.tray.displayBalloon({ title, content: body });
      else if (Notification.isSupported()) new Notification({ title, body }).show();
    } catch (error) {
      console.warn('Notification failed:', error.message);
    }
  }

  createTray() {
    if (this.tray) return;
    try {
      this.tray = new Tray(nativeImage.createFromPath(TRAY_ICON).resize({ width: 16, height: 16 }));
      this.tray.setToolTip('School Bell System');
      this.tray.on('double-click', () => this.show());
      this.updateTray();
      setInterval(() => this.updateTray(), 60000);
    } catch (error) {
      console.warn('Tray unavailable:', error.message);
    }
  }

  updateTray() {
    if (!this.tray) return;
    const next = this.actions.nextBells(3).map(e => ({ label: `${e.time.slice(0, 5)}  ${e.name}`, enabled: false }));
    this.tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open School Bell System', click: () => this.show() },
      { type: 'separator' },
      ...(next.length ? next : [{ label: 'No upcoming bells', enabled: false }]),
      { type: 'separator' },
      { label: 'Stop sound', click: () => this.actions.stopSound() },
      { label: 'Quit', click: () => this.confirmQuit() }
    ]));
  }

  async setupAutoLaunch(wanted) {
    try {
      const AutoLaunch = require('auto-launch');
      this.autoLauncher = new AutoLaunch({ name: 'School Bell System', path: app.getPath('exe') });
      this.startsWithSystem = await this.autoLauncher.isEnabled();
      if (wanted && !this.startsWithSystem && !this.actions.isDevelopment) await this.setAutoLaunch(true);
    } catch (error) {
      console.warn('Auto-launch setup failed:', error.message);
    }
    this.createMenu();
  }

  async setAutoLaunch(enable) {
    if (!this.autoLauncher) return;
    await this.autoLauncher[enable ? 'enable' : 'disable']();
    this.startsWithSystem = enable;
    this.createMenu();
  }

  popupMenu(label, x, y) {
    const item = Menu.getApplicationMenu()?.items.find(i => i.label === label);
    item?.submenu.popup({ window: this.getWindow(), x: Math.round(x), y: Math.round(y) });
  }

  createMenu() {
    const go = page => () => { this.show(); this.send('navigate', page); };
    const template = [
      { label: 'File', submenu: [
        { label: 'Import…', click: () => this.actions.importData() },
        { label: 'Export…', click: () => this.actions.exportData() },
        { type: 'separator' },
        { label: 'Hide to tray', accelerator: 'CmdOrCtrl+H', click: () => this.getWindow()?.hide() },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => this.confirmQuit() }
      ] },
      { label: 'View', submenu: [
        { label: 'Today', accelerator: 'CmdOrCtrl+1', click: go('today') },
        { label: 'Timetable', accelerator: 'CmdOrCtrl+2', click: go('timetable') },
        { label: 'Sounds', accelerator: 'CmdOrCtrl+3', click: go('sounds') },
        { type: 'separator' },
        { label: 'Stop sound', accelerator: 'CmdOrCtrl+Shift+S', click: () => this.actions.stopSound() },
        ...(this.actions.isDevelopment ? [{ role: 'reload' }, { role: 'toggleDevTools' }] : [])
      ] },
      { label: 'Help', submenu: [
        { label: 'Check for updates', click: () => this.actions.checkUpdates() },
        { label: 'User guide', click: () => shell.openExternal(`${REPO}#readme`) },
        { label: 'Report an issue', click: () => shell.openExternal(`${REPO}/issues`) },
        { label: 'About', click: () => this.about() }
      ] }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  }

  about() {
    const window = this.getWindow();
    if (!window) return;
    dialog.showMessageBox(window, {
      type: 'info',
      title: 'About',
      message: `School Bell System ${app.getVersion()}`,
      detail: `Electron ${process.versions.electron}\n© AtizaD, MIT License`
    });
  }

  async confirmQuit() {
    const options = {
      type: 'question',
      title: 'Quit School Bell System',
      message: 'Quit and stop all bells?',
      detail: 'No bell will ring until the app is opened again.',
      buttons: ['Cancel', 'Quit'],
      defaultId: 0,
      cancelId: 0
    };
    const window = this.getWindow();
    window?.show();
    const { response } = await (window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options));
    if (response !== 1) return;
    this.quitting = true;
    app.quit();
  }
}

module.exports = Shell;
