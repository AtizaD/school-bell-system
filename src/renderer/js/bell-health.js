// Warns about bells that cannot play or failed to play.
(function() {
  const banner = document.createElement('div');
  banner.setAttribute('role', 'alert');
  banner.style.cssText = 'display:none;position:fixed;left:16px;bottom:16px;max-width:460px;max-height:40vh;overflow:auto;' +
    'z-index:9999;padding:12px 16px;border-radius:8px;background:#fdecea;border:1px solid #c0392b;color:#7b1d12;font-size:14px;';

  async function refresh() {
    const health = await window.electronAPI.getBellHealth();
    const lines = [];
    if (!health.schedulerRunning) lines.push('The scheduler is stopped: no bells will ring.');
    if (health.lastResult && !health.lastResult.ok) lines.push(health.lastResult.message);
    if (health.missing.length) {
      lines.push(`${health.missing.length} audio file(s) used by bells are missing:`);
      health.missing.forEach(m => lines.push(`• ${m.file} (${m.bells.length} bell${m.bells.length > 1 ? 's' : ''})`));
    }
    banner.replaceChildren(...lines.map(text => {
      const row = document.createElement('div');
      row.textContent = text;
      return row;
    }));
    banner.style.display = lines.length ? 'block' : 'none';
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.body.appendChild(banner);
    window.electronAPI.onBellHealthChanged(refresh);
    // A scheduled bell takes over from any preview.
    window.electronAPI.onBellStarted(info => {
      window.html5AudioPlayer?.stopAudio();
      window.app?.showNotification(`Playing: ${info.name}`, 'info');
    });
    refresh();
    setInterval(refresh, 30000);
  });
})();
