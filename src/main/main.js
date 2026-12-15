const { app, powerMonitor, powerSaveBlocker } = require('electron');
const DataManager = require('./data-manager');
const Scheduler = require('./scheduler');
const BellPlayer = require('./bell-player');
const AudioWindowEngine = require('./audio-window');
const AudioLibrary = require('./audio-library');
const AuthManager = require('./auth-manager');
const Shell = require('./shell');
const createUpdater = require('./updater');
const registerIpc = require('./ipc');
const dataDialogs = require('./data-dialogs');
const { findMissingAudio } = require('./schedule-utils');

app.disableHardwareAcceleration();

const isDevelopment = process.argv.includes('--dev');
let ctx = null;

async function start() {
  const dataManager = new DataManager();
  await dataManager.initialize();

  const engine = new AudioWindowEngine();
  const library = new AudioLibrary(dataManager);
  const authManager = new AuthManager();
  let scheduler = null;
  let bellPlayer = null;

  const stopSound = async () => {
    await bellPlayer.stop();
    shell.send('sound-stop');
  };
  const importData = async () => {
    const imported = await dataDialogs.importData({ dataManager, library, getWindow: shell.getWindow });
    if (!imported) return;
    await scheduler.reloadSchedules();
    shell.updateTray();
    shell.getWindow()?.reload();
  };
  const exportData = () => dataDialogs.exportData({ dataManager, getWindow: shell.getWindow });

  const shell = new Shell({
    isDevelopment,
    stopSound,
    importData,
    exportData,
    checkUpdates: () => updater.check(true),
    nextBells: count => scheduler.getNextEvents(count)
  });
  const updater = createUpdater({ isDevelopment, getWindow: shell.getWindow });

  bellPlayer = new BellPlayer(dataManager, engine, {
    onStart: event => shell.send('bell-started', { name: event.name }),
    onResult: result => {
      if (!result.ok) shell.notify('Bell failed', result.message);
      shell.send('bell-health-changed');
    }
  });
  scheduler = new Scheduler(dataManager, bellPlayer);
  authManager.onSessionExpired = () => shell.send('session-expired');

  ctx = { dataManager, scheduler, bellPlayer, engine, library, authManager, shell, updater,
    isDevelopment, stopSound, importData, exportData };
  registerIpc(ctx);

  powerSaveBlocker.start('prevent-app-suspension');
  await engine.ensureWindow();
  await scheduler.init();
  powerMonitor.on('resume', () => scheduler.tick());

  shell.createTray();
  shell.createWindow();
  await shell.setupAutoLaunch(dataManager.getSettings().autoStart !== false);
  updater.start();

  const missing = findMissingAudio(dataManager.getAllSchedules(), await library.files());
  if (missing.length) {
    dataManager.logActivitySafe('audio_missing', `Missing audio files: ${missing.map(m => m.file).join(', ')}`);
    shell.notify('Missing bell audio', `${missing.length} file(s) used by bells are not in the library`);
  }
}

process.on('uncaughtException', error => {
  console.error('Uncaught exception:', error);
  ctx?.dataManager.logActivitySafe('uncaught_exception', error.message);
});
process.on('unhandledRejection', reason => {
  console.error('Unhandled rejection:', reason);
  ctx?.dataManager.logActivitySafe('unhandled_rejection', String(reason));
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => ctx?.shell.show());
  app.on('activate', () => ctx?.shell.show());
  // Stay in the tray when the window goes.
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => { if (ctx) ctx.shell.quitting = true; });
  app.on('will-quit', () => {
    if (!ctx) return;
    ctx.updater.stop();
    ctx.scheduler.stop();
    ctx.authManager.cleanup();
    ctx.dataManager.logActivitySafe('app_shutdown', 'Application shutdown');
  });
  app.whenReady().then(start).catch(error => {
    require('electron').dialog.showErrorBox('School Bell System could not start', error.stack || error.message);
    app.exit(1);
  });
}
