import { h, button, iconButton, empty, attempt } from '../ui.js';
import { DAYS, state, today, title, hhmm, byTime, at, nextBell, soundChips } from '../common.js';
import { editBell, ringNow } from '../bell-editor.js';

function countdown(date) {
  let s = Math.max(0, Math.round((date - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const hrs = Math.floor(s / 3600); s -= hrs * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d) return `${d}d ${hrs}h`;
  const pad = n => String(n).padStart(2, '0');
  return hrs ? `${hrs}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function hero(next) {
  if (!next) {
    return h('section', { class: 'hero' }, h('div', {}, h('div', { class: 'name' }, 'No bells scheduled'),
      h('div', { class: 'label' }, 'Add bells in the timetable or import a schedule.')));
  }
  const when = next.offset === 0 ? 'Today' : next.offset === 1 ? 'Tomorrow' : title(next.day);
  return h('section', { class: 'hero' },
    h('div', {}, h('div', { class: 'label' }, 'Next bell'), h('div', { class: 'name' }, next.bell.name), soundChips(next.bell)),
    h('div', {}, h('div', { class: 'count', 'data-countdown': String(next.date.getTime()) }, countdown(next.date)),
      h('div', { class: 'at' }, `${when} at ${hhmm(next.bell.time)}`)));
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

export function renderToday(refresh) {
  const day = today();
  const bells = byTime(state.data.schedules[day]);
  const next = nextBell(state.data.schedules);
  const volume = state.data.settings.volume ?? 80;
  const shown = h('strong', {}, `${volume}%`);

  const timeline = bells.length
    ? h('ul', { class: 'timeline' }, bells.map(bell => {
        const isNext = next && next.offset === 0 && next.bell.id === bell.id;
        const past = at(bell.time) <= new Date();
        return h('li', { class: [past && 'past', isNext && 'next', bell.enabled === false && 'off'].filter(Boolean).join(' ') },
          h('span', { class: 'time' }, hhmm(bell.time)),
          h('span', { class: 'dot' }),
          h('div', {}, h('div', { class: 'name' }, bell.name), soundChips(bell)),
          h('div', { class: 'row' },
            iconButton('play', 'Ring now', () => ringNow(day, bell)),
            iconButton('edit', 'Edit', () => editBell(day, bell, refresh))));
      }))
    : empty('Nothing rings today.', button('Add a bell', () => editBell(day, null, refresh), { glyph: 'plus' }));

  const last = state.data.health.lastResult;
  const count = DAYS.reduce((n, d) => n + (state.data.schedules[d] || []).filter(b => b.enabled !== false).length, 0);

  return h('div', { class: 'page' },
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Today'),
        h('div', { class: 'muted' }, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('div', { class: 'actions' },
        button('Stop sound', attempt(() => window.bell.stopSound()), { kind: 'danger', glyph: 'stop' }),
        button('Add bell', () => editBell(day, null, refresh), { kind: 'primary', glyph: 'plus' }))),
    alerts(),
    hero(next),
    h('div', { class: 'today-grid' },
      h('section', { class: 'card' }, h('h2', {}, `${title(day)}’s bells`), timeline),
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('h2', {}, 'Volume'),
          h('div', { class: 'row' },
            h('input', {
              type: 'range', min: 0, max: 100, value: String(volume), 'aria-label': 'Bell volume',
              oninput: e => { shown.textContent = `${e.target.value}%`; },
              onchange: attempt(async e => {
                await window.bell.updateSettings({ volume: Number(e.target.value) });
                state.data.settings.volume = Number(e.target.value);
              })
            }),
            shown)),
        h('section', { class: 'card' }, h('h2', {}, 'System'),
          h('div', { class: 'kv' }, h('span', {}, 'Scheduler'),
            h('span', { class: state.data.health.schedulerRunning ? 'good' : 'bad' }, state.data.health.schedulerRunning ? 'Running' : 'Stopped')),
          h('div', { class: 'kv' }, h('span', {}, 'Bells each week'), h('strong', {}, String(count))),
          h('div', { class: 'kv' }, h('span', {}, 'Sounds'), h('strong', {}, String(state.data.files.length))),
          h('div', { class: 'kv' }, h('span', {}, 'Last bell'),
            h('span', { class: last ? (last.ok ? 'good' : 'bad') : 'muted' },
              last ? `${last.name} ${last.ok ? 'played' : 'failed'}` : 'None since start')))))) ;
}

// Called every second; returns true when the page needs redrawing.
export function tickToday(root) {
  const el = root.querySelector('[data-countdown]');
  if (!el) return false;
  const target = Number(el.dataset.countdown);
  el.textContent = countdown(new Date(target));
  return Date.now() >= target;
}
