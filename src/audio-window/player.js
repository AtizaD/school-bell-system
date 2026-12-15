let audio = null;

const stop = () => {
  if (!audio) return;
  audio.onended = audio.onerror = null;
  audio.pause();
  audio = null;
};

window.bellAudio.onPlay((id, url, volume) => {
  stop();
  audio = new Audio(url);
  audio.volume = Math.max(0, Math.min(1, volume));
  audio.onended = () => window.bellAudio.done(id);
  audio.onerror = () => window.bellAudio.done(id, 'unsupported or damaged audio file');
  audio.play().catch(error => {
    if (error.name !== 'AbortError') window.bellAudio.done(id, error.message);
  });
});
window.bellAudio.onStop(stop);
window.bellAudio.onVolume(volume => { if (audio) audio.volume = Math.max(0, Math.min(1, volume)); });
