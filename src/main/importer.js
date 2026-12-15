const { DAYS, ensureEventIds, normalizeTemplate, validateSchedules } = require('./schedule-utils');

// Decides what a JSON file is and returns the data that should result from importing it.
function planImport(current, jsonText) {
  let incoming;
  try {
    incoming = JSON.parse(String(jsonText).replace(/^﻿/, ''));
  } catch {
    throw new Error('This is not a valid JSON file.');
  }
  if (incoming && Array.isArray(incoming.events) && !incoming.schedules) {
    throw new Error('This is a template file. Import it from the Templates page.');
  }
  const errors = validateSchedules(incoming && incoming.schedules);
  if (errors.length) throw new Error(errors.slice(0, 10).join('\n'));

  const kind = incoming.settings && typeof incoming.settings === 'object' ? 'backup' : 'schedules';
  const schedules = { ...incoming.schedules };
  for (const day of DAYS) if (!schedules[day]) schedules[day] = [];
  ensureEventIds(schedules);

  const data = kind === 'schedules'
    ? { ...current, schedules }
    : {
        ...current,
        schedules,
        templates: Array.isArray(incoming.templates) ? incoming.templates.filter(Boolean).map(normalizeTemplate) : current.templates,
        audioFiles: incoming.audioFiles || current.audioFiles,
        logs: current.logs,
        // The audio folder belongs to this computer, not to the file.
        settings: { ...current.settings, ...incoming.settings, audioPath: current.settings.audioPath }
      };
  const bells = DAYS.reduce((n, day) => n + schedules[day].length, 0);
  const unused = Object.keys(schedules).filter(k => !DAYS.includes(k) && schedules[k].length);
  return { kind, data, bells, unused };
}

module.exports = { planImport };
