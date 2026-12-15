import { h, button, empty, confirmBox, attempt } from '../ui.js';

const PROBLEM = /fail|error|missing|missed|interrupted|exception|rejection/;
let problemsOnly = false;

export async function renderActivity(refresh) {
  const logs = (await window.bell.logs()).filter(l => !problemsOnly || PROBLEM.test(l.type));
  return h('div', { class: 'page' },
    h('div', { class: 'head' }, h('h1', {}, 'Activity'),
      h('div', { class: 'actions' },
        h('label', { class: 'check' }, h('input', {
          type: 'checkbox', checked: problemsOnly, onchange: e => { problemsOnly = e.target.checked; refresh(); }
        }), 'Problems only'),
        button('Export', attempt(() => window.bell.exportLogs())),
        button('Clear', attempt(async () => {
          if (!await confirmBox('Clear activity', 'Remove every entry from the activity log?', 'Clear')) return;
          await window.bell.clearLogs();
          await refresh();
        }), { kind: 'danger' }))),
    h('section', { class: 'card' }, logs.length
      ? h('table', {}, h('tbody', {}, logs.map(log => h('tr', {},
          h('td', { class: 'tight muted' }, new Date(log.timestamp).toLocaleString()),
          h('td', { class: `wrap ${PROBLEM.test(log.type) ? 'bad' : ''}` }, log.message)))))
      : empty(problemsOnly ? 'No problems recorded.' : 'Nothing recorded yet.')));
}
