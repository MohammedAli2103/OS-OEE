async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getState: () => request('/api/state'),
  getSource: () => request('/api/source'),
  start: () => request('/api/simulation/start', { method: 'POST' }),
  pause: () => request('/api/simulation/pause', { method: 'POST' }),
  resume: () => request('/api/simulation/resume', { method: 'POST' }),
  reset: () => request('/api/simulation/reset', { method: 'POST' }),
  step: (target = 'auto') =>
    request('/api/simulation/step', {
      method: 'POST',
      body: JSON.stringify({ target })
    }),
  setStepMode: (enabled) =>
    request('/api/simulation/step-mode', {
      method: 'POST',
      body: JSON.stringify({ enabled })
    }),
  setConfig: (config) =>
    request('/api/simulation/config', {
      method: 'POST',
      body: JSON.stringify(config)
    }),
  controlProducer: (action) =>
    request('/api/producer', {
      method: 'POST',
      body: JSON.stringify({ action })
    }),
  controlConsumer: (action) =>
    request('/api/consumer', {
      method: 'POST',
      body: JSON.stringify({ action })
    }),
  runRaceDemo: (params) =>
    request('/api/race-demo', {
      method: 'POST',
      body: JSON.stringify(params)
    }),
  clearBackendEvents: () => request('/api/events/clear', { method: 'POST' }),
  restartEngine: () => request('/api/engine/restart', { method: 'POST' })
};
