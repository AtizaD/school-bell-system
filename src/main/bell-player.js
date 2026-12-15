const path = require('path');
const fs = require('fs').promises;

const FILE_GAP_MS = 2000;

// Plays one bell at a time. A newer bell cuts off the current one, which then stops for good.
class BellPlayer {
  constructor(dataManager, engine, { onStart, onResult, delay } = {}) {
    this.dataManager = dataManager;
    this.engine = engine; // { play(filePath, volume), stop(), setVolume(volume) }
    this.onStart = onStart || (() => {});
    this.onResult = onResult || (() => {});
    this.delay = delay || (ms => new Promise(resolve => setTimeout(resolve, ms)));
    this.run = 0;
    this.playing = null;
    this.lastResult = null;
  }

  filePath(filename) {
    return path.join(this.dataManager.getSettings().audioPath, filename);
  }

  async missingFiles(sequence) {
    const missing = [];
    for (const item of sequence || []) {
      try {
        await fs.access(this.filePath(item.audioFile));
      } catch {
        missing.push(item.audioFile);
      }
    }
    return missing;
  }

  async play(event) {
    const run = ++this.run;
    const cancelled = () => run !== this.run;
    if (this.playing) {
      this.dataManager.logActivitySafe('schedule_audio_interrupted', `"${this.playing}" cut off by "${event.name}"`);
    }
    this.playing = event.name;
    await this.engine.stop();
    this.onStart(event);

    const sequence = event.audioSequence || [];
    const failed = [];
    let played = 0;
    for (let i = 0; i < sequence.length && !cancelled(); i++) {
      const { audioFile, repeat } = sequence[i];
      if (i > 0) await this.delay(FILE_GAP_MS);
      for (let r = 0; r < (repeat || 1) && !cancelled(); r++) {
        if (r > 0) await this.delay((this.dataManager.getSettings().audioRepeatInterval || 3) * 1000);
        if (cancelled()) break;
        try {
          if ((await this.missingFiles([{ audioFile }])).length) throw new Error('file not found');
          if (cancelled()) break;
          const volume = this.dataManager.getSettings().volume ?? 80;
          await this.engine.play(this.filePath(audioFile), volume);
          played++;
        } catch (error) {
          if (cancelled()) break;
          failed.push({ file: audioFile, reason: error.message });
          break;
        }
      }
    }

    if (cancelled()) return { cancelled: true, played, failed };
    this.playing = null;

    let result;
    if (failed.length || !played) {
      const why = failed.map(f => `${f.file}: ${f.reason}`).join('; ') || 'no audio in this bell';
      result = { ok: false, name: event.name, played, failed, message: `"${event.name}" failed (${why})` };
      this.dataManager.logActivitySafe('schedule_audio_failed', result.message);
    } else {
      result = { ok: true, name: event.name, played, failed, message: `"${event.name}" played` };
      this.dataManager.logActivitySafe('schedule_audio_completed', result.message);
    }
    this.lastResult = { ...result, at: new Date().toISOString() };
    await this.dataManager.saveData().catch(() => {});
    this.onResult(result);
    return result;
  }

  async stop() {
    this.run++;
    this.playing = null;
    await this.engine.stop();
  }
}

module.exports = BellPlayer;
