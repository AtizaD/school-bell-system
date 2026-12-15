const fs = require('fs').promises;
const { dialog } = require('electron');
const { findMissingAudio } = require('./schedule-utils');

async function exportData({ dataManager, getWindow }) {
  const window = getWindow();
  if (!window) return;
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    title: 'Export School Bell Data',
    defaultPath: `school-bell-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON Files', extensions: ['json'] }]
  });
  if (canceled || !filePath) return;
  try {
    await fs.writeFile(filePath, await dataManager.exportData());
    dataManager.logActivitySafe('data_exported', `Data exported to ${filePath}`);
    await dialog.showMessageBox(window, { type: 'info', message: 'Exported', detail: filePath });
  } catch (error) {
    dialog.showErrorBox('Export Failed', error.message);
  }
}

// Previews the file, warns about missing audio, then imports. Returns true if data changed.
async function importData({ dataManager, library, getWindow }) {
  const window = getWindow();
  if (!window) return false;
  const picked = await dialog.showOpenDialog(window, {
    title: 'Import Schedule or Backup',
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (picked.canceled || !picked.filePaths.length) return false;

  try {
    const text = await fs.readFile(picked.filePaths[0], 'utf8');
    const plan = dataManager.previewImport(text);
    const missing = findMissingAudio(plan.data.schedules, await library.files());

    const lines = [plan.kind === 'schedules'
      ? 'Only the schedules are replaced. Settings, templates, audio and logs are kept.'
      : 'This is a full backup: schedules, settings and templates are replaced.',
    'The current data is backed up first.'];
    if (plan.unused.length) lines.push(`These lists never ring: ${plan.unused.join(', ')}.`);
    if (missing.length) {
      lines.push('', `${missing.length} audio file(s) are missing, so those bells will be silent:`,
        ...missing.slice(0, 10).map(m => `• ${m.file}`));
      if (missing.length > 10) lines.push(`…and ${missing.length - 10} more`);
    }

    const { response } = await dialog.showMessageBox(window, {
      type: missing.length ? 'warning' : 'question',
      title: 'Confirm Import',
      message: `Import ${plan.bells} bells?`,
      detail: lines.join('\n'),
      buttons: ['Cancel', 'Import'],
      defaultId: 0,
      cancelId: 0
    });
    if (response !== 1) return false;

    const done = await dataManager.importData(text);
    await dialog.showMessageBox(window, {
      type: 'info',
      message: `${done.bells} bells imported`,
      detail: `Previous data saved to:\n${done.backup}`
    });
    return true;
  } catch (error) {
    dialog.showErrorBox('Import Failed', error.message);
    return false;
  }
}

module.exports = { exportData, importData };
