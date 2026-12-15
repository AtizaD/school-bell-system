import { h, button, iconButton, empty, confirmBox, toast, attempt } from '../ui.js';
import { state, playButton, stopPreview } from '../common.js';

const size = bytes => bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const usage = file => Object.values(state.data.schedules).flat()
  .filter(b => (b.audioSequence || []).some(a => a.audioFile === file)).length;

let query = '';

export async function renderSounds(refresh) {
  const sounds = await window.bell.listSounds();
  const selected = new Set();

  const upload = attempt(async files => {
    let added = 0;
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let result = await window.bell.addSound(file.name, bytes, false);
        if (result.exists) {
          if (!await confirmBox('Replace sound', `“${file.name}” already exists. Replace it?`, 'Replace')) continue;
          result = await window.bell.addSound(file.name, bytes, true);
        }
        added++;
      } catch (error) {
        toast(error.message, true);
      }
    }
    if (added) toast(`${added} sound(s) added`);
    await refresh();
  });
  const picker = h('input', {
    type: 'file', multiple: true, accept: '.mp3,.wav,.m4a,.ogg,.aac', hidden: true,
    onchange: e => upload([...e.target.files])
  });

  const remove = attempt(async names => {
    const used = names.reduce((n, f) => n + usage(f), 0);
    const what = names.length === 1 ? `“${names[0]}”` : `${names.length} sounds`;
    const warning = used ? ` ${used} bell(s) use ${names.length === 1 ? 'it' : 'them'} and will be silent.` : '';
    if (!await confirmBox('Delete sound', `Delete ${what}?${warning}`)) return;
    stopPreview();
    await window.bell.deleteSounds(names);
    await refresh();
  });

  const bulk = button('Delete selected', () => remove([...selected]), { kind: 'danger', glyph: 'trash', disabled: true });
  const body = h('tbody');
  const draw = () => {
    selected.clear();
    bulk.disabled = true;
    const rows = sounds.filter(s => s.filename.toLowerCase().includes(query.toLowerCase()));
    body.replaceChildren(...rows.map(sound => {
      const count = usage(sound.filename);
      return h('tr', {},
        h('td', { class: 'tight' }, h('input', {
          type: 'checkbox', 'aria-label': `Select ${sound.filename}`,
          onchange: e => {
            if (e.target.checked) selected.add(sound.filename); else selected.delete(sound.filename);
            bulk.disabled = !selected.size;
          }
        })),
        h('td', { class: 'tight' }, playButton(sound.filename)),
        h('td', { class: 'wrap' }, sound.filename),
        h('td', { class: 'tight muted' }, count ? `${count} bell(s)` : 'Unused'),
        h('td', { class: 'tight muted' }, size(sound.size)),
        h('td', { class: 'tight' }, iconButton('trash', 'Delete', () => remove([sound.filename]), 'danger')));
    }));
  };
  draw();

  const card = h('section', {
    class: 'card drop',
    ondragover: e => { e.preventDefault(); card.classList.add('over'); },
    ondragleave: () => card.classList.remove('over'),
    ondrop: e => { e.preventDefault(); card.classList.remove('over'); upload([...e.dataTransfer.files]); }
  }, sounds.length
    ? [h('input', { type: 'search', placeholder: 'Search sounds', 'aria-label': 'Search sounds', value: query,
        oninput: e => { query = e.target.value; draw(); } }),
      h('table', { style: 'margin-top:12px' }, body)]
    : empty('No sounds yet. Drop audio files here.'));

  return h('div', { class: 'page' },
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Sounds'), h('div', { class: 'muted' }, 'MP3, WAV, M4A, OGG or AAC, up to 50 MB each')),
      h('div', { class: 'actions' }, bulk, button('Add sounds', () => picker.click(), { kind: 'primary', glyph: 'plus' }), picker)),
    card);
}
