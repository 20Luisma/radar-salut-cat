async function checkHealth() {
  const el = document.getElementById('health-status');
  if (!el) {
    return;
  }
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    el.textContent = `Servei actiu (${data.mode})`;
  } catch {
    el.textContent = 'Servei no disponible temporalment';
  }
}

void checkHealth();
