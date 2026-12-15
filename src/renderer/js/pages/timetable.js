import { h, button, iconButton, empty, confirmBox, attempt } from '../ui.js';
import { DAYS, title, state, hhmm, byTime, soundChips } from '../common.js';
import { editBell, ringNow } from '../bell-editor.js';
import { applyTemplate } from './templates.js';

export function renderTimetable(refresh) {
  const day = state.day;
  const bells = byTime(state.data.schedules[day]);

  const toggle = bell => h('input', {
    type: 'checkbox', class: 'switch', checked: bell.enabled !== false, 'aria-label': `${bell.name} on or off`,
    onchange: attempt(async e => { await window.bell.updateBell(day, bell.id, { enabled: e.target.checked }); await refresh(); })
  });
  const remove = attempt(async bell => {
    if (!await confirmBox('Delete bell', `Delete “${bell.name}” at ${hhmm(bell.time)} on ${title(day)}?`)) return;
    await window.bell.deleteBell(day, bell.id);
    await refresh();
  });

  const table = h('table', {},
    h('thead', {}, h('tr', {}, ['On', 'Time', 'Bell', 'Sounds', ''].map(t => h('th', {}, t)))),
    h('tbody', {}, bells.map(bell => h('tr', { class: bell.enabled === false ? 'off' : '' },
      h('td', { class: 'tight' }, toggle(bell)),
      h('td', { class: 'time tight' }, hhmm(bell.time)),
      h('td', {}, h('div', {}, bell.name), bell.notes && h('small', { class: 'muted' }, bell.notes)),
      h('td', {}, soundChips(bell)),
      h('td', { class: 'tight' },
        iconButton('play', 'Ring now', () => ringNow(day, bell)),
        iconButton('edit', 'Edit', () => editBell(day, bell, refresh)),
        iconButton('trash', 'Delete', () => remove(bell), 'danger'))))));

  return h('div', { class: 'page' },
    h('div', { class: 'head' }, h('h1', {}, 'Timetable'),
      h('div', { class: 'actions' },
        button('Apply template', () => applyTemplate(null, refresh), { glyph: 'templates' }),
        button('Add bell', () => editBell(day, null, refresh), { kind: 'primary', glyph: 'plus' }))),
    h('div', { class: 'tabs', role: 'tablist' }, DAYS.map(d => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(d === day),
      onclick: () => { state.day = d; refresh(); }
    }, title(d), h('small', {}, String((state.data.schedules[d] || []).length))))),
    h('section', { class: 'card' }, bells.length ? table
      : empty(`No bells on ${title(day)}.`, button('Add a bell', () => editBell(day, null, refresh), { glyph: 'plus' }))));
}
