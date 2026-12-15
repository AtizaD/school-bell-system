const fs = require('fs').promises;
const { app, ipcMain, dialog } = require('electron');
const { DAYS, findMissingAudio } = require('./schedule-utils');

// The complete list of things the page may ask the main process to do.
function registerIpc(ctx) {
  const { dataManager, scheduler, bellPlayer, engine, library, authManager, shell, isDevelopment } = ctx;
  const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => fn(...args));
  const changed = () => { shell.updateTray(); shell.send('bell-health-changed'); };

  const dayOf = day => {
    if (!DAYS.includes(day)) throw new Error(`Unknown day: ${day}`);
    return day;
  };

  handle('state', async () => {
    const data = dataManager.getData();
    const files = await library.files();
    return {
      schedules: data.schedules,
      templates: data.templates,
      settings: { ...data.settings, autoStart: shell.startsWithSystem },
      files,
      health: {
        schedulerRunning: scheduler.isRunning,
        lastResult: bellPlayer.lastResult,
        playing: bellPlayer.playing,
        missing: findMissingAudio(data.schedules, files)
      },
      version: app.getVersion()
    };
  });

  handle('bell-add', async (day, bell) => { await dataManager.addScheduleEvent(dayOf(day), bell); changed(); });
  handle('bell-update', async (day, id, bell) => { await dataManager.updateScheduleEvent(dayOf(day), id, bell); changed(); });
  handle('bell-delete', async (day, id) => { await dataManager.deleteScheduleEvent(dayOf(day), id); changed(); });
  handle('bell-ring', (day, bell) => scheduler.testEvent(day, bell));
  handle('sound-stop', () => ctx.stopSound());

  handle('library-list', () => library.list());
  handle('library-url', filename => library.dataUrl(filename));
  handle('library-add', async (filename, bytes, overwrite) => {
    if (overwrite) await bellPlayer.stop();
    const result = await library.add(filename, Buffer.from(bytes), { overwrite });
    changed();
    return result;
  });
  handle('library-delete', async filenames => {
    for (const filename of filenames) await library.remove(filename);
    changed();
  });

  handle('template-add', template => dataManager.addTemplate(template));
  handle('template-delete', id => dataManager.deleteTemplate(id));
  handle('template-apply', async (id, days, options) => {
    const count = await dataManager.applyTemplate(id, days.map(dayOf), options);
    changed();
    return count;
  });

  handle('settings-update', async updates => {
    const { autoStart, ...rest } = updates;
    if (autoStart !== undefined) await shell.setAutoLaunch(autoStart);
    await dataManager.updateSettings(autoStart === undefined ? rest : { ...rest, autoStart });
    if (rest.volume !== undefined) engine.setVolume(rest.volume);
    changed();
  });
  handle('settings-pick-folder', async () => {
    const picked = await dialog.showOpenDialog(shell.getWindow(), { properties: ['openDirectory', 'createDirectory'] });
    if (picked.canceled) return null;
    await dataManager.updateSettings({ audioPath: picked.filePaths[0] });
    changed();
    return picked.filePaths[0];
  });

  handle('logs-get', () => dataManager.getLogs(300).reverse());
  handle('logs-clear', () => dataManager.clearLogs());
  handle('logs-export', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(shell.getWindow(), {
      defaultPath: `bell-log-${new Date().toISOString().slice(0, 10)}.json`
    });
    if (!canceled) await fs.writeFile(filePath, JSON.stringify(dataManager.getLogs(10000), null, 2));
  });

  handle('data-export', () => ctx.exportData());
  handle('data-import', () => ctx.importData());
  handle('data-reset', async () => { await dataManager.reset(); changed(); });

  handle('auth-state', async () => isDevelopment
    ? { setup: true, loggedIn: true }
    : { setup: await authManager.isSetupComplete(), loggedIn: authManager.isLoggedIn() });
  handle('auth-create', (username, password) => authManager.createAdminUser(username, password));
  handle('auth-login', async (username, password) => {
    const result = await authManager.login(username, password);
    if (result.success) dataManager.logActivitySafe('user_login', `${username} logged in`);
    return result;
  });
  handle('auth-logout', () => authManager.logout());
  handle('auth-activity', () => authManager.updateActivity());
  handle('auth-password', (current, next) => authManager.changePassword(current, next));

  handle('check-updates', () => ctx.updater.check(true));
  handle('menu-popup', (label, x, y) => shell.popupMenu(label, x, y));
  handle('restart', () => {
    shell.quitting = true;
    app.relaunch();
    app.quit();
  });
}

module.exports = registerIpc;
