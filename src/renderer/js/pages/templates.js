import { h, button, iconButton, empty, modal, field, check, confirmBox, toast, attempt } from '../ui.js';
import { DAYS, title, state, hhmm, byTime } from '../common.js';

const summary = events => byTime(events).map(e => h('div', { class: 'kv' }, h('strong', {}, hhmm(e.time)), h('span', {}, e.name)));

export function applyTemplate(id, refresh) {
  const templates = state.data.templates;
  if (!templates.length) return toast('Create a template first', true);
  const pick = h('select', {}, templates.map(t => h('option', { value: t.id, selected: t.id === id }, `${t.name} (${t.events.length} bells)`)));
  const boxes = DAYS.map(d => h('input', { type: 'checkbox', value: d, checked: !id && d === state.day }));
  const replace = h('input', { type: 'checkbox' });
  const enable = h('input', { type: 'checkbox', checked: true });
  modal({
    title: 'Apply template',
    submit: 'Apply',
    body: [
      field('Template', pick),
      field('Days', h('div', { class: 'days' }, boxes.map((b, i) => check(title(DAYS[i]).slice(0, 3), b)))),
      check('Replace the bells already on those days', replace),
      check('Turn every applied bell on', enable)
    ],
    onSubmit: async () => {
      const days = boxes.filter(b => b.checked).map(b => b.value);
      if (!days.length) { toast('Pick at least one day', true); return false; }
      if (replace.checked && !await confirmBox('Replace bells',
        `Existing bells on ${days.map(title).join(', ')} will be removed.`, 'Replace')) return false;
      await window.bell.applyTemplate(pick.value, days, { replace: replace.checked, enable: enable.checked });
      toast('Template applied');
      await refresh();
    }
  });
}

function createTemplate(refresh) {
  const name = h('input', { type: 'text', required: true });
  const description = h('input', { type: 'text' });
  const source = h('select', {}, DAYS.filter(d => state.data.schedules[d]?.length)
    .map(d => h('option', { value: d }, `${title(d)} (${state.data.schedules[d].length} bells)`)));
  if (!source.options.length) return toast('Add some bells first', true);
  modal({
    title: 'New template',
    submit: 'Create',
    body: [field('Name', name), field('Description', description), field('Copy the bells from', source)],
    onSubmit: async () => {
      const events = state.data.schedules[source.value].map(({ id, ...bell }) => bell);
      await window.bell.addTemplate({ name: name.value.trim(), description: description.value.trim(), events, sourceDay: source.value, useCount: 0 });
      await refresh();
    }
  });
}

function download({ name, description, events }) {
  const blob = new Blob([JSON.stringify({ name, description, events, version: '1.0' }, null, 2)], { type: 'application/json' });
  const link = h('a', { href: URL.createObjectURL(blob), download: `template-${name.replace(/[^a-z0-9]/gi, '-')}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
}

const isBells = list => Array.isArray(list) && list.every(x => x && x.name && /^\d{1,2}:\d{2}(:\d{2})?$/.test(x.time));
// Times are sorted as text, so they need two-digit hours.
const clean = events => events.map(({ id, ...bell }) => ({ ...bell, time: bell.time.replace(/^(\d):/, '0$1:') }));

async function save(templates, refresh) {
  for (const template of templates) await window.bell.addTemplate({ ...template, useCount: 0 });
  toast(templates.length === 1 ? `Imported “${templates[0].name}”` : `Imported ${templates.length} templates`);
  await refresh();
}

// Accepts a one-day template, or a week timetable (one template per day).
async function importTemplate(text, refresh) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file is not valid JSON');
  }
  if (isBells(data?.events) && data.events.length) {
    return save([{ name: data.name || 'Imported template', description: data.description || '', events: clean(data.events) }], refresh);
  }
  const days = Object.entries(data?.schedules || {}).filter(([, list]) => isBells(list) && list.length);
  if (!days.length) throw new Error('No bells found. Choose a template or timetable file.');
  modal({
    title: 'This file holds a whole week',
    body: [
      h('p', {}, `Save its ${days.length} day lists as templates? Your timetable stays as it is.`),
      h('p', { class: 'muted', style: 'margin-top:8px' }, 'To replace the timetable instead, cancel and use Settings → Import.')
    ],
    submit: 'Save as templates',
    onSubmit: () => save(days.map(([day, list]) => ({
      name: `${data.name || 'Imported'} – ${title(day)}`, description: `${list.length} bells`, events: clean(list)
    })), refresh)
  });
}

export function renderTemplates(refresh) {
  const picker = h('input', {
    type: 'file', accept: '.json', hidden: true,
    onchange: attempt(async e => {
      const file = e.target.files[0];
      e.target.value = ''; // so the same file can be picked again
      if (file) await importTemplate(await file.text(), refresh);
    })
  });

  const card = template => h('section', { class: 'card' },
    h('h2', {}, template.name),
    h('div', { class: 'muted' }, template.description || `${template.events.length} bells`),
    h('div', { class: 'muted' }, template.useCount ? `Applied ${template.useCount} time(s)` : 'Not used yet'),
    h('div', { class: 'row', style: 'margin-top:12px' },
      button('Apply', () => applyTemplate(template.id, refresh), { kind: 'primary' }),
      button('View', () => modal({ title: template.name, body: summary(template.events) })),
      h('span', { class: 'fill' }),
      iconButton('copy', 'Duplicate', attempt(async () => {
        const { id, createdAt, lastUsed, ...rest } = template;
        await window.bell.addTemplate({ ...rest, name: `${template.name} (copy)`, useCount: 0 });
        await refresh();
      })),
      button('Export', () => download(template)),
      iconButton('trash', 'Delete', attempt(async () => {
        if (!await confirmBox('Delete template', `Delete “${template.name}”?`)) return;
        await window.bell.deleteTemplate(template.id);
        await refresh();
      }), 'danger')));

  return h('div', { class: 'page' },
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Templates'), h('div', { class: 'muted' }, 'Save a day’s bells and reuse them on other days')),
      h('div', { class: 'actions' }, button('Import', () => picker.click()), picker,
        button('New template', () => createTemplate(refresh), { kind: 'primary', glyph: 'plus' }))),
    state.data.templates.length ? h('div', { class: 'grid' }, state.data.templates.map(card))
      : h('section', { class: 'card' }, empty('No templates yet.')));
}
