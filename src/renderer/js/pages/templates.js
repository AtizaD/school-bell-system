import { h, button, iconButton, empty, modal, field, check, confirmBox, toast, attempt } from '../ui.js';
import { DAYS, title, state, hhmm, byTime } from '../common.js';

const daysOf = t => DAYS.filter(d => t.week?.[d]?.length);
const bellCount = t => t.week ? daysOf(t).reduce((n, d) => n + t.week[d].length, 0) : (t.events || []).length;
const kind = t => t.week ? `Week · ${daysOf(t).length} days` : 'One day';

const rows = events => byTime(events).map(e => h('div', { class: 'kv' }, h('strong', {}, hhmm(e.time)), h('span', {}, e.name)));
const summary = t => t.week
  ? daysOf(t).map(d => h('details', {}, h('summary', {}, `${title(d)} (${t.week[d].length})`), rows(t.week[d])))
  : rows(t.events || []);

export function applyTemplate(id, refresh) {
  const templates = state.data.templates;
  if (!templates.length) return toast('Create a template first', true);
  const pick = h('select', {}, templates.map(t => h('option', { value: t.id, selected: t.id === id }, `${t.name} (${bellCount(t)} bells)`)));
  const boxes = DAYS.map(d => h('input', { type: 'checkbox', value: d }));
  const replace = h('input', { type: 'checkbox' });
  const enable = h('input', { type: 'checkbox', checked: true });
  // A week template covers its own days and normally replaces them.
  const preset = () => {
    const template = templates.find(t => t.id === pick.value);
    const covered = template.week ? daysOf(template) : null;
    boxes.forEach(box => {
      box.disabled = !!covered && !covered.includes(box.value);
      box.checked = covered ? covered.includes(box.value) : !id && box.value === state.day;
    });
    replace.checked = !!covered;
  };
  pick.addEventListener('change', preset);
  preset();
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

const withoutIds = list => list.map(({ id, ...bell }) => bell);

function createTemplate(refresh) {
  const filled = DAYS.filter(d => state.data.schedules[d]?.length);
  if (!filled.length) return toast('Add some bells first', true);
  const name = h('input', { type: 'text', required: true });
  const description = h('input', { type: 'text' });
  const source = h('select', {}, h('option', { value: 'week' }, 'The whole week'),
    filled.map(d => h('option', { value: d }, `${title(d)} only (${state.data.schedules[d].length} bells)`)));
  modal({
    title: 'New template',
    submit: 'Create',
    body: [field('Name', name), field('Description', description), field('Save the bells of', source)],
    onSubmit: async () => {
      const content = source.value === 'week'
        ? { week: Object.fromEntries(filled.map(d => [d, withoutIds(state.data.schedules[d])])) }
        : { events: withoutIds(state.data.schedules[source.value]) };
      await window.bell.addTemplate({ name: name.value.trim(), description: description.value.trim(), ...content, useCount: 0 });
      await refresh();
    }
  });
}

function download({ name, description, events, week }) {
  const blob = new Blob([JSON.stringify({ name, description, events, week, version: '2.0' }, null, 2)], { type: 'application/json' });
  const link = h('a', { href: URL.createObjectURL(blob), download: `template-${name.replace(/[^a-z0-9]/gi, '-')}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
}

const isBells = list => Array.isArray(list) && list.every(x => x && x.name && /^\d{1,2}:\d{2}(:\d{2})?$/.test(x.time));
// Times are sorted as text, so they need two-digit hours.
const clean = list => withoutIds(list).map(bell => ({ ...bell, time: bell.time.replace(/^(\d):/, '0$1:') }));

// Accepts a one-day template, a week template or a week timetable. Each file becomes one template.
async function importTemplate(text, refresh) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file is not valid JSON');
  }
  const days = DAYS.map(d => [d, (data?.week || data?.schedules)?.[d]]).filter(([, list]) => isBells(list) && list.length);
  let content;
  if (days.length) content = { week: Object.fromEntries(days.map(([d, list]) => [d, clean(list)])) };
  else if (isBells(data?.events) && data.events.length) content = { events: clean(data.events) };
  else throw new Error('No bells found. Choose a template or timetable file.');
  const name = data.name || 'Imported template';
  await window.bell.addTemplate({ name, description: data.description || '', ...content, useCount: 0 });
  toast(`Imported “${name}”`);
  await refresh();
}

export function renderTemplates(refresh) {
  const templates = state.data.templates;
  const selected = new Set();
  const picker = h('input', {
    type: 'file', accept: '.json', hidden: true,
    onchange: attempt(async e => {
      const file = e.target.files[0];
      e.target.value = ''; // so the same file can be picked again
      if (file) await importTemplate(await file.text(), refresh);
    })
  });

  const remove = attempt(async list => {
    const what = list.length === 1 ? `“${list[0].name}”` : `${list.length} templates`;
    if (!await confirmBox('Delete templates', `Delete ${what}? Your timetable is not affected.`)) return;
    for (const template of list) await window.bell.deleteTemplate(template.id);
    await refresh();
  });

  const bulk = button('Delete selected', () => remove(templates.filter(t => selected.has(t.id))),
    { kind: 'danger', glyph: 'trash', disabled: true });
  const boxes = [];
  const all = h('input', { type: 'checkbox', 'aria-label': 'Select all templates' });
  const sync = () => {
    bulk.disabled = !selected.size;
    bulk.lastChild.textContent = selected.size ? `Delete selected (${selected.size})` : 'Delete selected';
    all.checked = selected.size === templates.length;
    all.indeterminate = selected.size > 0 && selected.size < templates.length;
  };
  all.addEventListener('change', () => {
    boxes.forEach(box => { box.checked = all.checked; });
    selected.clear();
    if (all.checked) templates.forEach(t => selected.add(t.id));
    sync();
  });

  const row = template => {
    const box = h('input', {
      type: 'checkbox', 'aria-label': `Select ${template.name}`,
      onchange: e => { if (e.target.checked) selected.add(template.id); else selected.delete(template.id); sync(); }
    });
    boxes.push(box);
    return h('tr', {},
      h('td', { class: 'tight' }, box),
      h('td', { class: 'wrap' }, h('strong', {}, template.name),
        template.description && h('div', { class: 'muted' }, template.description)),
      h('td', { class: 'tight' }, h('span', { class: 'chip' }, kind(template))),
      h('td', { class: 'tight muted' }, `${bellCount(template)} bells`),
      h('td', { class: 'tight' }, h('div', { class: 'row actions-row' },
        button('Apply', () => applyTemplate(template.id, refresh)),
        iconButton('eye', 'View bells', () => modal({ title: template.name, body: summary(template) })),
        iconButton('copy', 'Duplicate', attempt(async () => {
          const { id, createdAt, lastUsed, ...rest } = template;
          await window.bell.addTemplate({ ...rest, name: `${template.name} (copy)`, useCount: 0 });
          await refresh();
        })),
        iconButton('download', 'Export to file', () => download(template)),
        iconButton('trash', 'Delete', () => remove([template]), 'danger'))));
  };

  return h('div', { class: 'page' },
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Templates'), h('div', { class: 'muted' }, 'Save a day or a whole week and apply it later')),
      h('div', { class: 'actions' }, templates.length ? bulk : null, button('Import', () => picker.click()), picker,
        button('New template', () => createTemplate(refresh), { kind: 'primary', glyph: 'plus' }))),
    h('section', { class: 'card' }, templates.length
      ? h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, all), ['Name', 'Covers', 'Bells', ''].map(t => h('th', {}, t)))),
          h('tbody', {}, templates.map(row)))
      : empty('No templates yet.')));
}
