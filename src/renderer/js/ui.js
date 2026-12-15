// Small DOM helpers. Text is always set as text, so names with quotes are safe.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = {
  bell: 'M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0',
  today: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18',
  timetable: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  sounds: 'M9 18V5l10-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0M19 16a3 3 0 11-6 0 3 3 0 016 0',
  templates: 'M8 8h12v12H8zM4 16V4h12',
  activity: 'M4 12h4l2-7 4 14 2-7h4',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01',
  play: 'M7 5l11 7-11 7z', stop: 'M7 7h10v10H7z', plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7M12 9a3 3 0 100 6 3 3 0 000-6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', x: 'M6 6l12 12M18 6L6 18'
};

export function icon(name, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none',
    stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
    svg.setAttribute(k, v);
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export const button = (label, onclick, { kind = '', glyph, ...rest } = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...rest }, glyph && icon(glyph, 16), label);

export const iconButton = (glyph, title, onclick, kind = '') =>
  h('button', { type: 'button', class: `btn icon ${kind}`, title, 'aria-label': title, onclick }, icon(glyph, 17));

export function toast(message, isError = false) {
  const el = h('div', { class: `toast ${isError ? 'error' : ''}` }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), isError ? 7000 : 3500);
}

// Electron prefixes IPC errors with its own text; show only the reason.
export const reason = error => error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

export const attempt = fn => async (...args) => {
  try {
    return await fn(...args);
  } catch (error) {
    toast(reason(error), true);
  }
};

// Modal form. onSubmit may return false to keep it open.
export function modal({ title, body, submit = 'Save', danger = false, onSubmit }) {
  const dialog = h('dialog');
  const form = h('form', {
    onsubmit: async event => {
      event.preventDefault();
      try {
        if (onSubmit && await onSubmit() === false) return;
        dialog.close();
      } catch (error) {
        toast(reason(error), true);
      }
    }
  },
  h('header', {}, h('h2', {}, title)),
  h('div', { class: 'body' }, body),
  h('footer', {},
    button(onSubmit ? 'Cancel' : 'Close', () => dialog.close()),
    onSubmit && h('button', { type: 'submit', class: `btn primary ${danger ? 'danger' : ''}` }, submit)));
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export const confirmBox = (title, message, submit = 'Delete') => new Promise(resolve => {
  let ok = false;
  const dialog = modal({ title, body: h('p', {}, message), submit, danger: true, onSubmit: () => { ok = true; } });
  dialog.addEventListener('close', () => resolve(ok));
});

export const field = (label, control, hint) =>
  h('div', { class: 'field' }, h('label', {}, label), control, hint && h('small', { class: 'muted' }, hint));

export const check = (label, input) => h('label', { class: 'check' }, input, label);

export const empty = (message, action) => h('div', { class: 'empty' }, h('p', {}, message), action);
