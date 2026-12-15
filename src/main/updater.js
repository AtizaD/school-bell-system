const { app, dialog, shell } = require('electron');

const RELEASES = 'https://github.com/AtizaD/school-bell-system/releases';
const FOUR_HOURS = 4 * 60 * 60 * 1000;

function createUpdater({ isDevelopment, getWindow }) {
  let autoUpdater = null;
  try {
    autoUpdater = require('electron-updater').autoUpdater;
  } catch (error) {
    console.warn('Auto-updater not available:', error.message);
  }
  let timer = null;
  let asked = false;

  const ask = (options) => {
    const window = getWindow();
    return window ? dialog.showMessageBox(window, options) : Promise.resolve({ response: -1 });
  };
  const tell = (title, message) => ask({ type: 'info', title, message, buttons: ['OK'] });

  if (autoUpdater && !isDevelopment) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('error', error => console.error('Auto-updater error:', error.message));
    autoUpdater.on('update-available', async info => {
      const { response } = await ask({
        type: 'info',
        title: 'Update Available',
        message: `School Bell System ${info.version} is available`,
        detail: `You have ${app.getVersion()}.`,
        buttons: ['Download', 'Later', 'Release Notes'],
        cancelId: 1
      });
      if (response === 0) autoUpdater.downloadUpdate();
      if (response === 2) shell.openExternal(`${RELEASES}/tag/v${info.version}`);
    });
    autoUpdater.on('update-downloaded', async info => {
      const { response } = await ask({
        type: 'info',
        title: 'Update Ready',
        message: `Version ${info.version} is ready to install`,
        buttons: ['Restart Now', 'Later'],
        cancelId: 1
      });
      if (response === 0) autoUpdater.quitAndInstall(false, true);
    });
    autoUpdater.on('update-not-available', () => {
      if (asked) tell('No Updates', 'You are using the latest version.');
      asked = false;
    });
  }

  async function check(byUser = false) {
    if (!autoUpdater || isDevelopment) {
      if (byUser) await tell('Updates', 'Update checking is not available in this build.');
      return;
    }
    asked = byUser;
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      if (byUser) await tell('Update Check Failed', error.message);
    }
  }

  return {
    check,
    start() {
      if (!autoUpdater || isDevelopment) return;
      setTimeout(() => check(), 10000);
      timer = setInterval(() => check(), FOUR_HOURS);
    },
    stop() {
      clearInterval(timer);
    }
  };
}

module.exports = createUpdater;
