const { DAYS, parseTime } = require('./schedule-utils');

const TICK_MS = 1000;
const GRACE_MS = 2 * 60 * 1000; // a bell this late still rings (restart, sleep, stall)

// Checks the clock every second against the live schedule, so there are no per-bell jobs to lose.
class Scheduler {
  constructor(dataManager, bellPlayer, { now = () => new Date() } = {}) {
    this.dataManager = dataManager;
    this.bellPlayer = bellPlayer;
    this.now = now;
    this.timer = null;
    this.isRunning = false;
    this.isInitialized = false;
    this.lastCheck = null;
  }

  async init() {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.start();
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastCheck = new Date(this.now().getTime() - GRACE_MS);
    this.dataManager.logActivitySafe('scheduler_started', `Scheduler started with ${this.countBells()} weekly bells`);
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    if (!this.isRunning) return;
    clearInterval(this.timer);
    this.timer = null;
    this.isRunning = false;
    this.dataManager.logActivitySafe('scheduler_stopped', 'Scheduler stopped');
  }

  countBells() {
    return DAYS.reduce((n, day) => n + this.dataManager.getSchedule(day).filter(e => e.enabled !== false).length, 0);
  }

  // Bells with from < time <= to, oldest first.
  bellsBetween(from, to) {
    const found = [];
    const date = new Date(from);
    date.setHours(0, 0, 0, 0);
    for (; date <= to; date.setDate(date.getDate() + 1)) {
      const day = DAYS[date.getDay()];
      for (const event of this.dataManager.getSchedule(day)) {
        const t = event.enabled !== false && parseTime(event.time);
        if (!t) continue;
        const at = new Date(date);
        at.setHours(t.h, t.min, t.s, 0);
        if (at > from && at <= to) {
          const stamp = `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()} ${event.time}`;
          found.push({ day, event, at, key: `${stamp} ${event.id}` });
        }
      }
    }
    return found.sort((a, b) => a.at - b.at);
  }

  tick() {
    if (!this.isRunning) return;
    try {
      const now = this.now();
      // Clock moved back: carry on from here; fired keys stop repeats.
      if (now < this.lastCheck) this.lastCheck = now;
      const floor = new Date(now.getTime() - GRACE_MS);
      const from = this.lastCheck > floor ? this.lastCheck : floor;
      this.lastCheck = now;

      const fired = this.dataManager.getFiredBells();
      const due = this.bellsBetween(from, now).filter(b => !fired.includes(b.key));
      if (!due.length) return;

      const latest = due.pop();
      for (const bell of due) {
        this.dataManager.logActivitySafe('schedule_missed',
          `Skipped "${bell.event.name}" (${bell.day} ${bell.event.time}): a later bell was due`);
      }
      this.dataManager.markBellsFired([...due, latest].map(b => b.key));
      this.executeEvent(latest.event, latest.day);
    } catch (error) {
      this.dataManager.logActivitySafe('schedule_execution_error', error.message);
    }
  }

  async executeEvent(event, day) {
    this.dataManager.logActivitySafe('schedule_executed', `Started "${event.name}" on ${day} at ${event.time}`,
      { eventId: event.id, day, time: event.time });
    return this.bellPlayer.play(event);
  }

  async testEvent(day, event) {
    if (!event.audioSequence || event.audioSequence.length === 0) {
      throw new Error('Event has no audio sequence to test');
    }
    const missing = await this.bellPlayer.missingFiles(event.audioSequence);
    if (missing.length) throw new Error(`Missing audio files: ${missing.join(', ')}`);
    this.executeEvent(event, day); // not awaited: playback can last minutes
    return { success: true, message: `Playing "${event.name}"` };
  }

  async reloadSchedules() {
    this.dataManager.logActivitySafe('scheduler_reloaded', `Schedules reloaded: ${this.countBells()} weekly bells`);
  }

  getNextEvents(limit = 5) {
    const now = this.now();
    const end = new Date(now);
    end.setDate(end.getDate() + 7);
    return this.bellsBetween(now, end).slice(0, limit).map(b => ({
      name: b.event.name,
      time: b.event.time,
      day: b.day,
      date: b.at,
      timeUntil: Math.floor((b.at - now) / 1000)
    }));
  }

  getTodayEvents() {
    const today = this.now();
    const current = today.getHours() * 3600 + today.getMinutes() * 60 + today.getSeconds();
    return this.dataManager.getSchedule(DAYS[today.getDay()]).map(event => {
      const t = parseTime(event.time) || { h: 0, min: 0, s: 0 };
      const at = t.h * 3600 + t.min * 60 + t.s;
      return { ...event, isPast: at < current, isNext: at >= current };
    }).sort((a, b) => a.time.localeCompare(b.time));
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      isInitialized: this.isInitialized,
      totalJobs: this.countBells(),
      nextEvents: this.getNextEvents(5),
      jobs: []
    };
  }

  cleanup() {
    this.stop();
  }

  async emergencyStop() {
    this.stop();
    await this.bellPlayer.stop();
    this.dataManager.logActivitySafe('emergency_stop', 'Emergency stop activated');
    return { success: true, message: 'Emergency stop completed' };
  }
}

Scheduler.GRACE_MS = GRACE_MS;
module.exports = Scheduler;
