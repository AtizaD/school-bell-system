const fs = require('fs').promises;
const path = require('path');

const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.aac': 'audio/aac' };
const MAX_BYTES = 50 * 1024 * 1024;

// The audio folder is the source of truth for what can play.
class AudioLibrary {
  constructor(dataManager) {
    this.dataManager = dataManager;
  }

  folder() {
    return this.dataManager.getSettings().audioPath;
  }

  // Only plain file names are accepted, so nothing outside the folder is reachable.
  resolve(filename) {
    if (!filename || path.basename(filename) !== filename) throw new Error('Invalid file name');
    return path.join(this.folder(), filename);
  }

  async files() {
    const names = await fs.readdir(this.folder()).catch(() => []);
    return names.filter(name => MIME[path.extname(name).toLowerCase()]);
  }

  async list() {
    const rows = await Promise.all((await this.files()).map(async filename => {
      const stats = await fs.stat(path.join(this.folder(), filename)).catch(() => null);
      return stats && { filename, size: stats.size, addedAt: stats.mtime.toISOString() };
    }));
    return rows.filter(Boolean).sort((a, b) => a.filename.localeCompare(b.filename));
  }

  async dataUrl(filename) {
    const buffer = await fs.readFile(this.resolve(filename));
    return `data:${MIME[path.extname(filename).toLowerCase()] || 'audio/mpeg'};base64,${buffer.toString('base64')}`;
  }

  async add(filename, buffer, { overwrite = false } = {}) {
    if (!MIME[path.extname(filename).toLowerCase()]) throw new Error(`${filename}: not a supported audio type`);
    if (buffer.length > MAX_BYTES) throw new Error(`${filename}: larger than 50 MB`);
    await fs.mkdir(this.folder(), { recursive: true });
    try {
      await fs.writeFile(this.resolve(filename), buffer, { flag: overwrite ? 'w' : 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') return { exists: true };
      throw error;
    }
    this.dataManager.logActivitySafe('audio_file_uploaded', `Added ${filename}`);
    await this.dataManager.saveData();
    return { added: true };
  }

  async remove(filename) {
    await fs.unlink(this.resolve(filename));
    // Keep the stored library list in step for older exports.
    this.dataManager.data.audioFiles = (this.dataManager.data.audioFiles || []).filter(a => a.filename !== filename);
    this.dataManager.logActivitySafe('audio_file_deleted', `Deleted ${filename}`);
    await this.dataManager.saveData();
  }
}

module.exports = AudioLibrary;
