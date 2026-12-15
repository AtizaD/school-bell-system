import { h, toast, reason, iconButton } from './ui.js';

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export const title = day => day[0].toUpperCase() + day.slice(1);
export const today = () => DAYS[(new Date().getDay() + 6) % 7];
export const hhmm = time => time.slice(0, 5);
// "1st_-_2nd_high.mp3" reads as "1st - 2nd"; the full name stays in the tooltip.
export const shortName = file => file
  .replace(/\.(mp3|wav|m4a|ogg|aac)$/i, '')
  .replace(/_+/g, ' ')
  .replace(/ high( pitch)?$/i, '')
  .replace(/\s+/g, ' ')
  .trim();
export const byTime = list => [...(list || [])].sort((a, b) => a.time.localeCompare(b.time));

export const state = { data: null, page: 'today', day: today(), helpTab: 'guide' };

export function at(time, offset = 0) {
  const [hours, minutes, seconds] = time.split(':').map(Number);
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hours, minutes, seconds || 0, 0);
  return date;
}

export function nextBell(schedules) {
  const start = DAYS.indexOf(today());
  for (let offset = 0; offset < 8; offset++) {
    const day = DAYS[(start + offset) % 7];
    for (const bell of byTime(schedules[day])) {
      if (bell.enabled !== false && at(bell.time, offset) > new Date()) {
        return { bell, day, offset, date: at(bell.time, offset) };
      }
    }
  }
  return null;
}

export function soundChips(bell) {
  const have = new Set(state.data.files);
  const sequence = bell.audioSequence || [];
  if (!sequence.length) return h('span', { class: 'chip bad' }, 'No sound');
  return h('div', { class: 'chips' }, sequence.map(item => h('span', {
    class: `chip ${have.has(item.audioFile) ? '' : 'bad'}`,
    title: have.has(item.audioFile) ? item.audioFile : `Missing: ${item.audioFile}`
  }, shortName(item.audioFile) + (item.repeat > 1 ? ` ×${item.repeat}` : ''))));
}

// One preview at a time, played in this window only.
let audio = null;
let playing = null;
const listeners = new Set();
const announce = () => listeners.forEach(fn => fn(playing));

export function stopPreview() {
  audio?.pause();
  audio = null;
  playing = null;
  announce();
}

export async function preview(filename) {
  if (playing === filename) return stopPreview();
  stopPreview();
  playing = filename;
  announce();
  try {
    const url = await window.bell.soundUrl(filename);
    if (playing !== filename) return;
    audio = new Audio(url);
    audio.volume = (state.data.settings.volume ?? 80) / 100;
    audio.onended = stopPreview;
    await audio.play();
  } catch (error) {
    stopPreview();
    toast(`Cannot play ${filename}: ${reason(error)}`, true);
  }
}

export function playButton(filename) {
  const el = iconButton(playing === filename ? 'stop' : 'play', 'Preview', () => preview(filename));
  const update = now => {
    if (!el.isConnected) return listeners.delete(update);
    el.replaceChildren(...iconButton(now === filename ? 'stop' : 'play', 'Preview', null).childNodes);
  };
  queueMicrotask(() => listeners.add(update));
  return el;
}
