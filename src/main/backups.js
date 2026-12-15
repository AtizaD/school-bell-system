const fs = require('fs').promises;
const path = require('path');

// Writes <label>-<time>.json and keeps only the newest `keep` files of that label.
async function writeBackup(folder, label, json, keep) {
  await fs.mkdir(folder, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(folder, `${label}-${stamp}.json`);
  await fs.writeFile(file, json, { encoding: 'utf8', flag: 'wx' });
  const old = (await fs.readdir(folder)).filter(f => f.startsWith(`${label}-`)).sort().slice(0, -keep);
  for (const f of old) await fs.unlink(path.join(folder, f)).catch(() => {});
  return file;
}

async function hasBackupToday(folder, label) {
  const today = new Date().toISOString().slice(0, 10);
  const files = await fs.readdir(folder).catch(() => []);
  return files.some(f => f.startsWith(`${label}-${today}`));
}

module.exports = { writeBackup, hasBackupToday };
