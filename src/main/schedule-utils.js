// Pure helpers for schedules: no Electron imports, so tests can load them.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function parseTime(time) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(time || '').trim());
  if (!m) return null;
  const [h, min, s] = [+m[1], +m[2], +(m[3] || 0)];
  return h < 24 && min < 60 && s < 60 ? { h, min, s } : null;
}

// Gives every event a unique id. Returns true if anything changed.
function ensureEventIds(schedules) {
  const seen = new Set();
  let changed = false;
  for (const events of Object.values(schedules || {})) {
    if (!Array.isArray(events)) continue;
    for (const event of events) {
      if (!event.id || seen.has(event.id)) {
        event.id = newId();
        changed = true;
      }
      seen.add(event.id);
    }
  }
  return changed;
}

// Every template ends up with either `week` or `events`, whatever saved it.
function normalizeTemplate(template) {
  const bells = list => (Array.isArray(list) ? list.filter(b => b && b.name && parseTime(b.time)) : []);
  const { schedules, events, week, ...rest } = template || {};
  const source = week || schedules;
  const days = DAYS.map(day => [day, bells(source?.[day])]).filter(([, list]) => list.length);
  const base = { ...rest, id: rest.id || newId(), name: rest.name || 'Unnamed template' };
  return days.length ? { ...base, week: Object.fromEntries(days) } : { ...base, events: bells(events) };
}

function validateSchedules(schedules) {
  if (!schedules || typeof schedules !== 'object' || Array.isArray(schedules)) {
    return ['The file has no schedules.'];
  }
  const errors = [];
  if (!DAYS.some(day => Array.isArray(schedules[day]))) errors.push('The file has no weekday schedules.');
  for (const [day, events] of Object.entries(schedules)) {
    if (!Array.isArray(events)) {
      errors.push(`${day}: not a list of bells`);
      continue;
    }
    events.forEach((e, i) => {
      const label = `${day} bell ${i + 1}${e && e.name ? ` (${e.name})` : ''}`;
      if (!e || !e.name) errors.push(`${label}: has no name`);
      else if (!parseTime(e.time)) errors.push(`${label}: invalid time "${e.time}"`);
      else if (e.audioSequence !== undefined &&
        (!Array.isArray(e.audioSequence) || e.audioSequence.some(a => !a || typeof a.audioFile !== 'string'))) {
        errors.push(`${label}: invalid audio list`);
      }
    });
  }
  return errors;
}

// Audio files that enabled weekday bells need but the library folder lacks.
function findMissingAudio(schedules, availableFiles) {
  const have = new Set(availableFiles);
  const missing = new Map();
  for (const day of DAYS) {
    for (const event of schedules[day] || []) {
      if (event.enabled === false) continue;
      for (const item of event.audioSequence || []) {
        if (have.has(item.audioFile)) continue;
        if (!missing.has(item.audioFile)) missing.set(item.audioFile, []);
        missing.get(item.audioFile).push(`${day} ${String(event.time).slice(0, 5)} ${event.name}`);
      }
    }
  }
  return [...missing].map(([file, bells]) => ({ file, bells }));
}

module.exports = { DAYS, newId, parseTime, ensureEventIds, normalizeTemplate, validateSchedules, findMissingAudio };
