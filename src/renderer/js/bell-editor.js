import { h, modal, field, check, iconButton, toast, attempt } from './ui.js';
import { DAYS, title, state, playButton, shortName, stopPreview } from './common.js';

export function editBell(day, bell, refresh) {
  const sequence = (bell?.audioSequence || []).map(item => ({ ...item }));
  const name = h('input', { type: 'text', required: true, value: bell?.name || '' });
  const time = h('input', { type: 'time', step: '1', required: true, value: bell?.time || '' });
  const notes = h('textarea', { rows: 2 }, bell?.notes || '');
  const enabled = h('input', { type: 'checkbox', checked: bell?.enabled !== false });
  const dayBoxes = DAYS.map(d => h('input', { type: 'checkbox', value: d, checked: d === day }));
  const list = h('ul', { class: 'seq' });

  const move = (i, step) => {
    const [item] = sequence.splice(i, 1);
    sequence.splice(i + step, 0, item);
    draw();
  };
  function draw() {
    list.replaceChildren(...sequence.map((item, i) => h('li', { class: 'row' },
      h('span', { class: 'fill', title: item.audioFile }, shortName(item.audioFile)),
      h('input', {
        type: 'number', min: 1, max: 10, value: String(item.repeat || 1), title: 'Times to play', 'aria-label': 'Times to play',
        style: 'width:64px', oninput: e => { item.repeat = Math.max(1, Math.min(10, Number(e.target.value) || 1)); }
      }),
      playButton(item.audioFile),
      i > 0 && iconButton('up', 'Move up', () => move(i, -1)),
      i < sequence.length - 1 && iconButton('down', 'Move down', () => move(i, 1)),
      iconButton('x', 'Remove', () => { sequence.splice(i, 1); draw(); }))));
  }

  const add = h('select', {
    'aria-label': 'Add a sound',
    onchange: () => {
      if (add.value) sequence.push({ audioFile: add.value, repeat: 1 });
      add.value = '';
      draw();
    }
  }, h('option', { value: '' }, '+ Add a sound…'), state.data.files.map(f => h('option', { value: f }, shortName(f))));
  draw();

  const dialog = modal({
    title: bell ? `Edit bell · ${title(day)}` : 'New bell',
    body: [
      h('div', { class: 'row' },
        h('div', { class: 'fill' }, field('Name', name)),
        field('Time', time)),
      field('Sounds, played in order', h('div', {}, list, add)),
      !bell && field('Days', h('div', { class: 'days' }, dayBoxes.map((box, i) => check(title(DAYS[i]).slice(0, 3), box)))),
      field('Notes', notes),
      check('Bell is on', enabled)
    ],
    onSubmit: async () => {
      const value = {
        name: name.value.trim(),
        time: time.value.length === 5 ? `${time.value}:00` : time.value,
        notes: notes.value.trim(),
        enabled: enabled.checked,
        audioSequence: sequence
      };
      if (!value.name) { toast('Give the bell a name', true); return false; }
      if (bell) {
        await window.bell.updateBell(day, bell.id, value);
      } else {
        const days = dayBoxes.filter(b => b.checked).map(b => b.value);
        if (!days.length) { toast('Pick at least one day', true); return false; }
        for (const d of days) await window.bell.addBell(d, { ...value });
      }
      await refresh();
    }
  });
  dialog.addEventListener('close', stopPreview);
}

export const ringNow = attempt(async (day, bell) => {
  stopPreview();
  await window.bell.ringBell(day, bell); // the bell itself announces that it started
});
