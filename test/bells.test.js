const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bell-'));
const load = Module._load;
Module._load = (request, ...rest) => request === 'electron'
  ? { app: { getPath: () => tmp } }
  : load(request, ...rest);

const DataManager = require('../src/main/data-manager');
const Scheduler = require('../src/main/scheduler');
const BellPlayer = require('../src/main/bell-player');
const { planImport } = require('../src/main/importer');
const { DAYS, ensureEventIds, findMissingAudio } = require('../src/main/schedule-utils');

const bell = (time, name, files = ['a.mp3'], extra = {}) =>
  ({ name, time, enabled: true, audioSequence: files.map(audioFile => ({ audioFile, repeat: 1 })), ...extra });
const week = (extra) => Object.fromEntries(DAYS.map(d => [d, extra[d] || []]));

function fakeData(schedules, settings = { audioPath: tmp, volume: 80 }) {
  const fired = [];
  const logs = [];
  ensureEventIds(schedules);
  return {
    logs,
    getSchedule: d => schedules[d] || [],
    getSettings: () => settings,
    getFiredBells: () => fired,
    markBellsFired: k => fired.push(...k),
    logActivitySafe: (type, message) => logs.push({ type, message }),
    saveData: async () => {}
  };
}

// 2026-12-14 is a Monday.
const at = (h, m, s = 0, day = 14) => new Date(2026, 11, day, h, m, s);

function clockedScheduler(data, start) {
  let now = start;
  const rung = [];
  const s = new Scheduler(data, { play: async e => rung.push(e.name) }, { now: () => now });
  s.isRunning = true;
  s.lastCheck = new Date(start - Scheduler.GRACE_MS);
  return { s, rung, set: t => { now = t; s.tick(); } };
}

test('every bell in a large timetable rings, without ids in the file', () => {
  const day = [];
  for (let i = 0; i < 300; i++) day.push(bell(`${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00`, `b${i}`));
  const { rung, set } = clockedScheduler(fakeData(week({ monday: day })), at(0, 0, 0));
  for (let i = 0; i < 300; i++) set(at(Math.floor(i / 60), i % 60, 0));
  assert.strictEqual(rung.length, 300);
});

test('a bell rings once, even if the clock is turned back', () => {
  const { rung, set } = clockedScheduler(fakeData(week({ monday: [bell('06:00:00', 'rise')] })), at(5, 59, 59));
  set(at(6, 0, 0));
  set(at(6, 0, 1));
  set(at(5, 59, 0));
  set(at(6, 0, 2));
  assert.deepStrictEqual(rung, ['rise']);
});

test('a bell just missed still rings; an old one does not', () => {
  const data = fakeData(week({ monday: [bell('06:00:00', 'old'), bell('08:00:00', 'recent')] }));
  const { rung, set } = clockedScheduler(data, at(5, 0));
  set(at(8, 1, 0)); // woke from sleep
  assert.deepStrictEqual(rung, ['recent']);
});

test('catch-up works across midnight', () => {
  const data = fakeData(week({ monday: [bell('23:59:30', 'late')] }));
  const { rung, set } = clockedScheduler(data, at(23, 59, 0));
  set(at(0, 0, 10, 15));
  assert.deepStrictEqual(rung, ['late']);
});

test('disabled bells stay silent and the next week is listed', () => {
  const data = fakeData(week({ monday: [bell('06:00:00', 'off', ['a.mp3'], { enabled: false }), bell('07:00:00', 'on')] }));
  const { s } = clockedScheduler(data, at(8, 0));
  assert.deepStrictEqual(s.getNextEvents(5).map(e => e.name), ['on']);
  assert.strictEqual(s.countBells(), 1);
});

test('a newer bell stops the older one for good', async () => {
  for (const f of ['1.mp3', '2.mp3', '3.mp3']) fs.writeFileSync(path.join(tmp, f), 'x');
  const heard = [];
  let finish;
  const engine = {
    play: file => new Promise(resolve => { heard.push(path.basename(file)); finish = resolve; }),
    stop: async () => finish && finish()
  };
  const player = new BellPlayer(fakeData(week({})), engine, { delay: async () => {} });
  const first = player.play(bell('21:20:00', 'carol', ['1.mp3', '2.mp3']));
  while (!heard.length) await new Promise(r => setImmediate(r));
  const second = player.play(bell('21:29:00', 'anthem', ['3.mp3']));
  while (heard.length < 2) await new Promise(r => setImmediate(r));
  finish();
  assert.strictEqual((await first).cancelled, true);
  assert.strictEqual((await second).ok, true);
  assert.deepStrictEqual(heard, ['1.mp3', '3.mp3']);
});

test('a missing file is reported as a failure and the rest still plays', async () => {
  fs.writeFileSync(path.join(tmp, 'ok.mp3'), 'x');
  const data = fakeData(week({}));
  const player = new BellPlayer(data, { play: async () => {}, stop: async () => {} }, { delay: async () => {} });
  const result = await player.play(bell('06:00:00', 'mix', ['gone.mp3', 'ok.mp3']));
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.played, 1);
  assert.match(result.message, /gone\.mp3/);
  assert.ok(!data.logs.some(l => l.type === 'schedule_audio_completed'));
});

test('missing audio is listed with the bells that need it', () => {
  const schedules = week({ monday: [bell('06:00:00', 'x', ['gone.mp3'])] });
  assert.deepStrictEqual(findMissingAudio(schedules, ['a.mp3']), [{ file: 'gone.mp3', bells: ['monday 06:00 x'] }]);
});

const current = () => ({
  schedules: week({ monday: [bell('06:00:00', 'before')] }),
  settings: { audioPath: '/school/audio', volume: 55 },
  templates: [{ id: 't' }], audioFiles: [{ id: 'f' }], logs: [{ id: 'l' }], metadata: {}
});

test('importing schedules keeps settings, templates, audio and logs', () => {
  const file = { name: 'ALLL', schedules: { monday: [bell('07:00:00', 'after')], default: [] } };
  const { data, kind } = planImport(current(), JSON.stringify(file));
  assert.strictEqual(kind, 'schedules');
  assert.strictEqual(data.schedules.monday[0].name, 'after');
  assert.ok(data.schedules.monday[0].id);
  assert.strictEqual(data.settings.volume, 55);
  assert.strictEqual(data.templates.length + data.audioFiles.length + data.logs.length, 3);
});

test('a full backup never moves the audio folder', () => {
  const file = { schedules: week({}), settings: { audioPath: 'C:/other', volume: 20 }, templates: [] };
  const { data } = planImport(current(), JSON.stringify(file));
  assert.strictEqual(data.settings.audioPath, '/school/audio');
  assert.strictEqual(data.settings.volume, 20);
});

test('bad files are rejected', () => {
  for (const text of ['nope', '{}', '{"name":"t","events":[]}', JSON.stringify({ schedules: { monday: [{ name: 'x', time: '25:00' }] } })]) {
    assert.throws(() => planImport(current(), text));
  }
});

test('data manager: ids added on load, backup written before import, overlapping saves safe', async () => {
  fs.writeFileSync(path.join(tmp, 'school-bell-data.json'), JSON.stringify({
    schedules: week({ monday: [bell('06:00:00', 'a'), bell('07:00:00', 'b')] }), metadata: {}
  }));
  const dm = new DataManager();
  await dm.loadData();
  const ids = dm.data.schedules.monday.map(e => e.id);
  assert.ok(ids[0] && ids[1] && ids[0] !== ids[1]);
  await Promise.all([dm.saveData(), dm.saveData(), dm.saveData()]);
  const { backup } = await dm.importData(JSON.stringify({ schedules: week({}) }));
  assert.strictEqual(JSON.parse(fs.readFileSync(backup)).schedules.monday.length, 2);
  assert.strictEqual(JSON.parse(fs.readFileSync(dm.dataPath)).schedules.monday.length, 0);
});

test('a damaged data file is recovered from the backup', async () => {
  const dm = new DataManager();
  fs.writeFileSync(dm.backupPath, JSON.stringify({ schedules: week({ monday: [bell('06:00:00', 'kept')] }), metadata: {} }));
  fs.writeFileSync(dm.dataPath, '{ broken');
  await dm.loadData();
  assert.strictEqual(dm.data.schedules.monday[0].name, 'kept');
  assert.ok(fs.existsSync(`${dm.dataPath}.damaged`));
});

test('applying a template gives fresh ids; reset keeps the audio folder and backs up', async () => {
  const dm = new DataManager();
  await dm.loadData();
  dm.data.schedules = week({ monday: [bell('06:00:00', 'a', ['a.mp3'], { id: 'x' })] });
  dm.data.templates = [{ id: 't', name: 'T', events: [bell('07:00:00', 'b', ['a.mp3'], { enabled: false })] }];
  const audioPath = dm.data.settings.audioPath;
  await dm.applyTemplate('t', ['monday', 'tuesday']);
  assert.deepStrictEqual(dm.data.schedules.monday.map(e => e.name), ['a', 'b']);
  assert.notStrictEqual(dm.data.schedules.monday[1].id, dm.data.schedules.tuesday[0].id);
  assert.strictEqual(dm.data.schedules.tuesday[0].enabled, true);
  await dm.applyTemplate('t', ['monday'], { replace: true, enable: false });
  assert.deepStrictEqual(dm.data.schedules.monday.map(e => [e.name, e.enabled]), [['b', false]]);
  await dm.reset();
  assert.strictEqual(dm.data.schedules.tuesday.length, 0);
  assert.strictEqual(dm.data.settings.audioPath, audioPath);
  assert.ok(fs.readdirSync(dm.backupFolder).some(f => f.startsWith('before-reset')));
});

test('the sound library refuses paths outside its folder and will not overwrite silently', async () => {
  const AudioLibrary = require('../src/main/audio-library');
  const folder = fs.mkdtempSync(path.join(tmp, 'lib-'));
  const dm = { getSettings: () => ({ audioPath: folder }), data: {}, logActivitySafe() {}, saveData: async () => {} };
  const library = new AudioLibrary(dm);
  await assert.rejects(library.add('../out.mp3', Buffer.from('x')));
  await assert.rejects(library.add('notes.txt', Buffer.from('x')));
  assert.deepStrictEqual(await library.add("Mary's ⧸ a.mp3", Buffer.from('x')), { added: true });
  assert.deepStrictEqual(await library.add("Mary's ⧸ a.mp3", Buffer.from('y')), { exists: true });
  assert.deepStrictEqual(await library.files(), ["Mary's ⧸ a.mp3"]);
});

test('a week template restores each day its own bells and leaves other days alone', async () => {
  const dm = new DataManager();
  await dm.loadData();
  dm.data.schedules = week({ tuesday: [bell('05:00:00', 'old')], friday: [bell('05:00:00', 'stays')] });
  dm.data.templates = [{ id: 'w', name: 'Xmas', week: { monday: [bell('06:00:00', 'mon')], tuesday: [bell('07:00:00', 'tue')] } }];
  assert.strictEqual(await dm.applyTemplate('w', ['monday', 'tuesday', 'friday'], { replace: true }), 2);
  assert.deepStrictEqual(['monday', 'tuesday', 'friday'].map(d => dm.data.schedules[d][0].name), ['mon', 'tue', 'stays']);
});

test('templates saved in other shapes are repaired on load', async () => {
  const dm = new DataManager();
  const old = [{ id: 'a', name: 'Old week', schedules: { monday: [bell('06:00:00', 'm')] } }, { id: 'b', name: 'Empty' }, null];
  fs.writeFileSync(dm.dataPath, JSON.stringify({ schedules: week({}), templates: old, metadata: {} }));
  await dm.loadData();
  assert.strictEqual(dm.data.templates.length, 2);
  assert.strictEqual(dm.data.templates[0].week.monday[0].name, 'm');
  assert.deepStrictEqual(dm.data.templates[1].events, []);
  assert.strictEqual(await dm.applyTemplate('a', ['monday']), 1);
});
