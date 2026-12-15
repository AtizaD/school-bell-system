import { h, icon, button, field, toast, reason } from './ui.js';
import { state, stopPreview } from './common.js';
import { editBell } from './bell-editor.js';
import { renderToday, tickToday } from './pages/today.js';
import { renderTimetable } from './pages/timetable.js';
import { renderSounds } from './pages/sounds.js';
import { renderTemplates } from './pages/templates.js';
import { renderActivity } from './pages/activity.js';
import { renderSettings } from './pages/settings.js';
import { renderHelp } from './pages/help.js';

const PAGES = {
  today: ['Today', renderToday],
  timetable: ['Timetable', renderTimetable],
  sounds: ['Sounds', renderSounds],
  templates: ['Templates', renderTemplates],
  activity: ['Activity', renderActivity],
  settings: ['Settings', renderSettings],
  help: ['Help', renderHelp]
};

const root = document.getElementById('root');
let view = null;
let unlocked = false;
let drawing = 0;

async function refresh() {
  if (!unlocked) return;
  const turn = ++drawing;
  try {
    state.data = await window.bell.state();
    const page = await PAGES[state.page][1](refresh);
    if (turn !== drawing || !unlocked) return;
    const top = view.scrollTop;
    view.replaceChildren(page);
    view.scrollTop = top;
  } catch (error) {
    toast(reason(error), true);
  }
}

function go(target) {
  const [page, tab] = target.split(':');
  if (tab) state.helpTab = tab;
  if (!unlocked || !PAGES[page]) return;
  stopPreview();
  state.page = page;
  root.querySelectorAll('.nav[data-page]').forEach(n =>
    n.dataset.page === page ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current'));
  view.scrollTop = 0;
  refresh();
}

function showApp() {
  unlocked = true;
  view = h('main');
  const nav = Object.entries(PAGES).map(([key, [label]]) =>
    h('button', { type: 'button', class: 'nav', 'data-page': key, onclick: () => go(key) }, icon(key), label));
  root.replaceChildren(h('div', { class: 'layout' },
    h('nav', { class: 'side' },
      nav,
      h('div', { class: 'grow' }),
      h('div', { class: 'clock' }, h('strong', { id: 'time' }), h('span', { id: 'date' })),
      h('button', { type: 'button', class: 'nav', onclick: async () => { await window.bell.logout(); lock(); } }, 'Log out')),
    view));
  tick();
  go('today');
}

function lock() {
  unlocked = false;
  stopPreview();
  document.querySelectorAll('dialog').forEach(d => d.close());
  state.data = null;
  showGate();
}

async function showGate() {
  const { setup, loggedIn } = await window.bell.authState();
  if (loggedIn) return showApp();
  const user = h('input', { type: 'text', required: true, minlength: 3, maxlength: 20, autocomplete: 'username' });
  const pass = h('input', { type: 'password', required: true, minlength: setup ? 1 : 6, autocomplete: setup ? 'current-password' : 'new-password' });
  const again = h('input', { type: 'password', required: true, autocomplete: 'new-password' });
  root.replaceChildren(h('div', { class: 'gate' }, h('form', {
    onsubmit: async event => {
      event.preventDefault();
      try {
        if (!setup) {
          if (pass.value !== again.value) throw new Error('The passwords do not match');
          await window.bell.createAdmin(user.value.trim(), pass.value);
        }
        await window.bell.login(user.value.trim(), pass.value);
        showApp();
      } catch (error) {
        toast(reason(error), true);
        pass.value = '';
        pass.focus();
      }
    }
  },
  h('div', { class: 'emblem' }, icon('bell', 30)),
  h('h1', {}, 'School Bell'),
  h('p', { class: 'muted' }, setup ? 'Sign in to manage the bells. Bells ring whether or not you are signed in.' : 'Create the administrator account.'),
  field('Username', user),
  field('Password', pass, !setup && 'At least 6 characters, with a number'),
  !setup && field('Password again', again),
  button(setup ? 'Sign in' : 'Create account', null, { kind: 'primary', type: 'submit' }))));
  user.focus();
}

function tick() {
  const time = document.getElementById('time');
  if (!time) return;
  const now = new Date();
  time.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  document.getElementById('date').textContent = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  if (state.page === 'today' && state.data && tickToday(view) && !document.querySelector('dialog')) refresh();
}
setInterval(tick, 1000);

window.bell.onNavigate(go);
const refreshToday = () => {
  if (state.page === 'today' && !document.querySelector('dialog')) refresh();
};
window.bell.onSoundStop(() => { stopPreview(); refreshToday(); });
window.bell.onSessionExpired(() => { lock(); toast('Signed out after inactivity'); });
window.bell.onBellStarted(info => {
  stopPreview();
  // Today has its own "Ringing now" bar.
  if (state.page !== 'today') toast(`Ringing: ${info.name}`);
  refreshToday();
});
window.bell.onHealthChanged(refreshToday);

let lastActivity = 0;
for (const type of ['pointerdown', 'keydown', 'mousemove']) {
  document.addEventListener(type, () => {
    if (!unlocked || Date.now() - lastActivity < 10000) return;
    lastActivity = Date.now();
    window.bell.activity();
  });
}
document.addEventListener('keydown', event => {
  if (unlocked && (event.ctrlKey || event.metaKey) && event.key === 'n' && !document.querySelector('dialog')) {
    event.preventDefault();
    editBell(state.day, null, refresh);
  }
});

document.body.classList.add(window.bell.platform);
for (const el of document.querySelectorAll('#titlebar button')) {
  el.addEventListener('click', () => {
    const { left, bottom } = el.getBoundingClientRect();
    window.bell.menu(el.textContent, left, bottom);
  });
}

showGate();
