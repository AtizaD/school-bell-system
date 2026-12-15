import { h, button, field, check, modal, confirmBox, toast, attempt } from '../ui.js';
import { state } from '../common.js';

export function renderSettings(refresh) {
  const settings = state.data.settings;
  const save = attempt(async updates => {
    await window.bell.updateSettings(updates);
    toast('Saved');
    await refresh();
  });
  const number = (key, fallback, min, max, step = 1) => h('input', {
    type: 'number', min, max, step, value: String(settings[key] ?? fallback),
    onchange: e => e.target.reportValidity() && save({ [key]: Number(e.target.value) })
  });
  const volume = h('input', {
    type: 'range', min: 0, max: 100, value: String(settings.volume ?? 80),
    onchange: e => save({ volume: Number(e.target.value) })
  });

  const password = () => {
    const current = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
    const next = h('input', { type: 'password', required: true, minlength: 6, autocomplete: 'new-password' });
    const again = h('input', { type: 'password', required: true, autocomplete: 'new-password' });
    modal({
      title: 'Change password',
      body: [field('Current password', current), field('New password', next, 'At least 6 characters, with a number'), field('New password again', again)],
      onSubmit: async () => {
        if (next.value !== again.value) { toast('The new passwords do not match', true); return false; }
        const result = await window.bell.changePassword(current.value, next.value);
        if (!result.success) { toast(result.error || result.message, true); return false; }
        toast('Password changed');
      }
    });
  };
  const reset = attempt(async () => {
    if (!await confirmBox('Reset everything', 'This removes all schedules, templates, activity and settings. Sound files stay. A backup is saved first.', 'Reset')) return;
    await window.bell.resetData();
    toast('Reset done');
    await refresh();
  });

  const card = (heading, ...content) => h('section', { class: 'card' }, h('h2', {}, heading), content);

  return h('div', { class: 'page' },
    h('div', { class: 'head' }, h('h1', {}, 'Settings'), h('span', { class: 'muted' }, `Version ${state.data.version}`)),
    h('div', { class: 'settings' },
      card('Sound',
        field(`Bell volume: ${settings.volume ?? 80}%`, volume),
        field('Pause between repeats (seconds)', number('audioRepeatInterval', 3, 0, 30, 0.5)),
        field('Sound folder', h('input', { type: 'text', readonly: true, value: settings.audioPath })),
        button('Change folder', attempt(async () => { if (await window.bell.pickAudioFolder()) await refresh(); }))),
      card('Application',
        check('Start automatically when the computer starts', h('input', {
          type: 'checkbox', checked: !!settings.autoStart, onchange: e => save({ autoStart: e.target.checked })
        })),
        h('div', { style: 'margin-top:14px' }, field('Activity entries to keep', number('maxLogEntries', 1000, 100, 10000, 100))),
        h('div', { class: 'actions' }, button('Change password', password), button('Restart app', attempt(async () => {
          if (await confirmBox('Restart', 'Bells will not ring while the app restarts.', 'Restart')) await window.bell.restart();
        })))),
      card('Data',
        h('p', { class: 'muted', style: 'margin-bottom:12px' },
          'Importing a schedule file replaces only the schedules. A backup is saved before every import.'),
        h('div', { class: 'actions' },
          button('Import', attempt(() => window.bell.importData())),
          button('Export', attempt(() => window.bell.exportData())),
          button('Reset everything', reset, { kind: 'danger' })))));
}
