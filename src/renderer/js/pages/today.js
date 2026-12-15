import { h, icon, button, iconButton, empty, attempt } from '../ui.js';
import { DAYS, state, today, title, hhmm, byTime, at, nextBell, soundChips } from '../common.js';
import { editBell, ringNow } from '../bell-editor.js';

const RADIUS = 66;
const LENGTH = 2 * Math.PI * RADIUS;
let showEarlier = false;

function countdown(date) {
  let s = Math.max(0, Math.round((date - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const hrs = Math.floor(s / 3600); s -= hrs * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d) return `${d}d ${hrs}h`;
  const pad = n => String(n).padStart(2, '0');
  return hrs ? `${hrs}h ${pad(m)}m` : `${m}:${pad(s)}`; // short enough to fit the ring
}

const svg = (tag, attrs) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// Share of the wait between the previous bell and the next that is still left.
const remaining = (from, to) => Math.min(1, Math.max(0, (to - Date.now()) / Math.max(1, to - from)));

function ring(from, to) {
  const root = svg('svg', { viewBox: '0 0 150 150', width: 150, height: 150, 'aria-hidden': 'true' });
  const base = { cx: 75, cy: 75, r: RADIUS, fill: 'none', 'stroke-width': 9 };
  root.append(svg('circle', { ...base, class: 'ring-track' }), svg('circle', {
    ...base, class: 'ring-left', 'stroke-linecap': 'round', transform: 'rotate(-90 75 75)',
    'stroke-dasharray': LENGTH, 'stroke-dashoffset': LENGTH * (1 - remaining(from, to))
  }));
  return h('div', { class: 'ring' }, root,
    h('div', { class: 'ring-text' },
      h('div', { class: 'count', 'data-from': String(from), 'data-countdown': String(to) }, countdown(new Date(to))),
      h('small', {}, 'to go')));
}

const dayLabel = next => next.offset === 0 ? 'Today' : next.offset === 1 ? 'Tomorrow' : title(next.day);

// The bells that follow the next one, on the same day.
const after = next => byTime(state.data.schedules[next.day])
  .filter(b => b.enabled !== false && b.time > next.bell.time).slice(0, 3);

function hero(next, bells) {
  if (!next) {
    return h('section', { class: 'hero plain' }, h('div', {}, h('div', { class: 'name' }, 'No bells scheduled'),
      h('div', { class: 'label' }, 'Add bells in the timetable or import a schedule.')));
  }
  const earlier = bells.filter(b => b.enabled !== false && at(b.time) <= new Date()).at(-1);
  const from = earlier ? at(earlier.time) : new Date(new Date().setHours(0, 0, 0, 0));
  const then = after(next);
  return h('section', { class: 'hero' },
    ring(from.getTime(), next.date.getTime()),
    h('div', { class: 'hero-main' },
      h('div', { class: 'label' }, `Next bell · ${dayLabel(next)} at ${hhmm(next.bell.time)}`),
      h('div', { class: 'name' }, next.bell.name),
      soundChips(next.bell)),
    then.length ? h('div', { class: 'then' }, h('div', { class: 'label' }, 'Then'),
      then.map(b => h('div', { class: 'then-row' }, h('strong', {}, hhmm(b.time)), h('span', {}, b.name)))) : null);
}

function ringing() {
  const name = state.data.health.playing;
  if (!name) return null;
  return h('section', { class: 'ringing' },
    h('span', { class: 'bars' }, h('i'), h('i'), h('i'), h('i')),
    h('div', {}, h('small', {}, 'Ringing now'), h('strong', {}, name)),
    button('Stop', attempt(() => window.bell.stopSound()), { glyph: 'stop' }));
}

const share = date => (date.getHours() * 60 + date.getMinutes()) / 1440 * 100;

// The whole day on one line: a dot per bell and a marker for now.
function dayStrip(bells, next) {
  if (!bells.length) return null;
  return h('section', { class: 'card' },
    h('h2', {}, 'Day at a glance'),
    h('div', { class: 'strip' },
      h('div', { class: 'strip-fill', style: `width:${share(new Date())}%` }),
      bells.map(b => h('span', {
        class: ['pin', at(b.time) <= new Date() && 'past', next?.offset === 0 && next.bell.id === b.id && 'next',
          b.enabled === false && 'off'].filter(Boolean).join(' '),
        style: `left:${share(at(b.time))}%`,
        title: `${hhmm(b.time)}  ${b.name}`
      })),
      h('span', { class: 'now', style: `left:${share(new Date())}%` })),
    h('div', { class: 'hours' }, ['00', '03', '06', '09', '12', '15', '18', '21', '24'].map(t => h('span', {}, t))));
}

const tile = (glyph, value, label, tone = '') => h('div', { class: `tile ${tone}` },
  h('span', { class: 'tile-icon' }, icon(glyph, 20)), h('div', {}, h('strong', {}, value), h('small', {}, label)));

function tiles(day, bells) {
  const on = bells.filter(b => b.enabled !== false);
  const done = on.filter(b => at(b.time) <= new Date()).length;
  const week = DAYS.reduce((n, d) => n + (state.data.schedules[d] || []).filter(b => b.enabled !== false).length, 0);
  const { lastResult, schedulerRunning, missing } = state.data.health;
  const bad = !schedulerRunning || missing.length || (lastResult && !lastResult.ok);
  return h('div', { class: 'tiles' },
    tile('bell', `${done} / ${on.length}`, 'bells passed today'),
    tile('timetable', String(week), 'bells each week'),
    tile('sounds', String(state.data.files.length), 'sounds ready'),
    tile(bad ? 'activity' : 'today', bad ? 'Check' : 'All good',
      !schedulerRunning ? 'Scheduler stopped' : missing.length ? 'Sounds are missing'
        : lastResult ? `Last: ${lastResult.name}` : 'Scheduler running', bad ? 'warn' : 'ok'));
}

export function alerts() {
  const { health } = state.data;
  const items = [];
  if (!health.schedulerRunning) items.push(h('div', { class: 'alert' }, 'The scheduler is stopped. No bells will ring.'));
  if (health.lastResult && !health.lastResult.ok) items.push(h('div', { class: 'alert' }, health.lastResult.message));
  if (health.missing.length) {
    items.push(h('div', { class: 'alert' },
      h('strong', {}, `${health.missing.length} sound(s) used by bells are missing, so those bells will be silent.`),
      h('details', {}, h('summary', {}, 'Show files'),
        health.missing.map(m => h('div', {}, `${m.file} — ${m.bells.length} bell(s)`)))));
  }
  return items;
}

function timeline(day, bells, next, refresh) {
  if (!bells.length) return empty('Nothing rings today.', button('Add a bell', () => editBell(day, null, refresh), { glyph: 'plus' }));
  const past = bells.filter(b => at(b.time) <= new Date());
  // Keep the last bell in view; fold away the ones before it.
  const hidden = showEarlier ? 0 : Math.max(0, past.length - 1);
  const rows = [];
  let part = '';
  for (const bell of bells.slice(hidden)) {
    const name = bell.time < '12' ? 'Morning' : bell.time < '17' ? 'Afternoon' : 'Evening';
    if (name !== part) rows.push(h('li', { class: 'part' }, part = name));
    const isNext = next && next.offset === 0 && next.bell.id === bell.id;
    rows.push(h('li', { class: [at(bell.time) <= new Date() && 'past', isNext && 'next', bell.enabled === false && 'off'].filter(Boolean).join(' ') },
      h('span', { class: 'time' }, hhmm(bell.time)),
      h('span', { class: 'dot' }),
      h('div', {}, h('div', { class: 'name' }, bell.name), soundChips(bell)),
      h('div', { class: 'row tools' },
        iconButton('play', 'Ring now', () => ringNow(day, bell)),
        iconButton('edit', 'Edit', () => editBell(day, bell, refresh)))));
  }
  return [
    past.length > 1 && h('button', { type: 'button', class: 'earlier', onclick: () => { showEarlier = !showEarlier; refresh(); } },
      showEarlier ? 'Hide earlier bells' : `Show ${hidden} earlier bell(s)`),
    h('ul', { class: 'timeline' }, rows)
  ];
}

function weekCard(refresh) {
  const counts = DAYS.map(d => (state.data.schedules[d] || []).filter(b => b.enabled !== false).length);
  const max = Math.max(1, ...counts);
  return h('section', { class: 'card' }, h('h2', {}, 'This week'),
    h('div', { class: 'week' }, DAYS.map((d, i) => h('button', {
      type: 'button', class: d === today() ? 'current' : '', title: `${title(d)}: ${counts[i]} bells`,
      onclick: () => { state.day = d; document.querySelector('[data-page=timetable]').click(); }
    }, h('small', {}, String(counts[i])), h('span', { class: 'column' }, h('span', { style: `height:${counts[i] / max * 100}%` })),
    h('small', {}, title(d).slice(0, 2))))));
}

function volumeCard() {
  const volume = state.data.settings.volume ?? 80;
  const shown = h('strong', {}, `${volume}%`);
  return h('section', { class: 'card' }, h('h2', {}, 'Volume'),
    h('div', { class: 'row' }, icon('sounds'),
      h('input', {
        type: 'range', min: 0, max: 100, value: String(volume), 'aria-label': 'Bell volume',
        oninput: e => { shown.textContent = `${e.target.value}%`; },
        onchange: attempt(async e => {
          await window.bell.updateSettings({ volume: Number(e.target.value) });
          state.data.settings.volume = Number(e.target.value);
        })
      }),
      shown));
}

export function renderToday(refresh) {
  const day = today();
  const bells = byTime(state.data.schedules[day]);
  const next = nextBell(state.data.schedules);
  const hour = new Date().getHours();

  return h('div', { class: 'page' },
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'),
        h('div', { class: 'muted' }, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('div', { class: 'actions' },
        button('Stop sound', attempt(() => window.bell.stopSound()), { kind: 'danger', glyph: 'stop' }),
        button('Add bell', () => editBell(day, null, refresh), { kind: 'primary', glyph: 'plus' }))),
    alerts(),
    ringing(),
    hero(next, bells),
    tiles(day, bells),
    dayStrip(bells, next),
    h('div', { class: 'today-grid' },
      h('section', { class: 'card' }, h('h2', {}, `${title(day)}’s bells`), timeline(day, bells, next, refresh)),
      h('div', { class: 'stack' }, volumeCard(), weekCard(refresh))));
}

// Called every second; returns true when the page needs redrawing.
export function tickToday(root) {
  const el = root.querySelector('[data-countdown]');
  if (!el) return false;
  const from = Number(el.dataset.from);
  const to = Number(el.dataset.countdown);
  el.textContent = countdown(new Date(to));
  root.querySelector('.ring-left')?.setAttribute('stroke-dashoffset', LENGTH * (1 - remaining(from, to)));
  return Date.now() >= to;
}
