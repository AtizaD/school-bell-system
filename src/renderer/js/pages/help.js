import { h, icon, button, toast, attempt } from '../ui.js';
import { state } from '../common.js';
import { SUPPORT } from '../support.js';

const GUIDE = [
  ['Getting started', [
    'Add your audio files on the Sounds page. You can drag them onto the page.',
    'Add bells on the Timetable page. Give each a name, a time, its sounds and the days it rings.',
    'Press Ring now on a bell to hear it before you rely on it.'
  ]],
  ['Daily use', [
    'Today shows the next bell, the countdown and the rest of the day.',
    'Closing the window does not stop the bells. The app stays in the tray, near the clock.',
    'Stop sound ends a bell that is playing. A newer bell also cuts off an older one.',
    'Turn a bell off with its switch on the Timetable page to skip it without deleting it.'
  ]],
  ['Templates and seasons', [
    'Save the whole week with Templates → New template before a special season.',
    'Apply a template to switch timetables, and apply your saved one to switch back.'
  ]],
  ['Import, export and backups', [
    'Settings → Export saves your timetable, templates and settings to a file. Sound files are not included.',
    'Importing a timetable file replaces the bells and keeps your sounds and settings.',
    'A backup is made before every import or reset.'
  ]],
  ['If a bell does not ring', [
    'Check Today for a red warning about missing sounds or a stopped scheduler.',
    'Check the computer is on, signed in to Windows and not put to sleep by hand.',
    'Check the volume in the app, in Windows and on the amplifier.',
    'Activity → Problems only shows what went wrong and when.'
  ]]
];

const TABS = { guide: 'User guide', support: 'Contact support', about: 'About' };

const guide = () => GUIDE.map(([heading, lines]) => h('section', { class: 'card' },
  h('h2', {}, heading), h('ul', { class: 'guide' }, lines.map(line => h('li', {}, line)))));

function support() {
  const lines = [['Contact', SUPPORT.name], ['Phone', SUPPORT.phone], ['WhatsApp', SUPPORT.whatsapp],
    ['Email', SUPPORT.email], ['Hours', SUPPORT.hours]].filter(([, value]) => value);
  const details = () => [
    `School Bell System ${state.data.version}`,
    `Sounds: ${state.data.files.length}, missing: ${state.data.health.missing.length}`,
    state.data.health.lastResult ? state.data.health.lastResult.message : 'No bell has rung since the app started'
  ].join('\n');
  return [
    h('section', { class: 'card' }, h('h2', {}, 'Need help?'),
      lines.length ? lines.map(([label, value]) => h('div', { class: 'kv' }, h('span', {}, label), h('strong', { class: 'selectable' }, value)))
        : h('p', {}, 'Contact your school’s ICT administrator.')),
    h('section', { class: 'card' }, h('h2', {}, 'What to send'),
      h('p', { class: 'muted', style: 'margin-bottom:12px' }, 'Say what you did, what you expected and what happened. These help too:'),
      h('div', { class: 'actions' },
        button('Copy system details', attempt(async () => { await navigator.clipboard.writeText(details()); toast('Copied'); })),
        button('Export activity log', attempt(() => window.bell.exportLogs()))))
  ];
}

const about = () => h('section', { class: 'card about' },
  h('span', { class: 'emblem' }, icon('bell', 30)),
  h('h2', {}, 'School Bell System'),
  h('p', { class: 'muted' }, `Version ${state.data.version}`),
  h('p', {}, 'Rings school bells and plays announcements and music on a weekly timetable. It works without an internet connection.'),
  h('p', { class: 'muted' }, 'Developed by AtizaD · © 2025–2026 · MIT Licence'),
  h('div', { class: 'actions' }, button('Check for updates', attempt(() => window.bell.checkUpdates()))));

export function renderHelp(refresh) {
  const tab = state.helpTab;
  return h('div', { class: 'page narrow' },
    h('div', { class: 'head' }, h('h1', {}, 'Help')),
    h('div', { class: 'tabs', role: 'tablist' }, Object.entries(TABS).map(([key, label]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(key === tab),
      onclick: () => { state.helpTab = key; refresh(); }
    }, label))),
    tab === 'support' ? support() : tab === 'about' ? about() : guide());
}
