const { contextBridge, ipcRenderer } = require('electron');

const call = channel => (...args) => ipcRenderer.invoke(channel, ...args);
const listen = channel => fn => ipcRenderer.on(channel, (event, payload) => fn(payload));

contextBridge.exposeInMainWorld('bell', {
  state: call('state'),
  addBell: call('bell-add'),
  updateBell: call('bell-update'),
  deleteBell: call('bell-delete'),
  ringBell: call('bell-ring'),
  stopSound: call('sound-stop'),
  listSounds: call('library-list'),
  soundUrl: call('library-url'),
  addSound: call('library-add'),
  deleteSounds: call('library-delete'),
  addTemplate: call('template-add'),
  deleteTemplate: call('template-delete'),
  applyTemplate: call('template-apply'),
  updateSettings: call('settings-update'),
  pickAudioFolder: call('settings-pick-folder'),
  logs: call('logs-get'),
  clearLogs: call('logs-clear'),
  exportLogs: call('logs-export'),
  exportData: call('data-export'),
  importData: call('data-import'),
  resetData: call('data-reset'),
  authState: call('auth-state'),
  createAdmin: call('auth-create'),
  login: call('auth-login'),
  logout: call('auth-logout'),
  activity: call('auth-activity'),
  changePassword: call('auth-password'),
  restart: call('restart'),
  menu: call('menu-popup'),
  checkUpdates: call('check-updates'),
  platform: process.platform,
  onNavigate: listen('navigate'),
  onBellStarted: listen('bell-started'),
  onHealthChanged: listen('bell-health-changed'),
  onSoundStop: listen('sound-stop'),
  onSessionExpired: listen('session-expired')
});
