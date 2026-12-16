import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';

const PORT = 4099;
const BASE = `http://127.0.0.1:${PORT}`;

async function api(route, method = 'GET', body = undefined) {
  const res = await fetch(`${BASE}${route}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function waitForHealth(timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await api('/api/health');
      if (r.status === 200 && r.data.ok && r.data.engineRunning) return r.data;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Backend health check timed out');
}

async function main() {
  const serverProc = spawn('node', [path.resolve('backend', 'server.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stderr = '';
  serverProc.stderr.on('data', (d) => (stderr += d.toString()));

  const abortCtrl = new AbortController();
  const sseMessages = [];
  let sseTask = null;

  try {
    const health = await waitForHealth();
    assert.equal(health.engineRunning, true);
    assert.ok(health.pid > 0);
    console.log(`PASS: Backend healthy (C engine PID=${health.pid})`);

    // Connect SSE stream
    const sseRes = await fetch(`${BASE}/api/events`, { signal: abortCtrl.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();

    sseTask = (async () => {
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          if (!frame.trim() || frame.startsWith(':')) continue;
          const lines = frame.split('\n');
          let event = 'message';
          let dataStr = '';
          for (const l of lines) {
            if (l.startsWith('event: ')) event = l.slice(7).trim();
            else if (l.startsWith('data: ')) dataStr += l.slice(6);
          }
          if (dataStr) {
            sseMessages.push({ event, data: JSON.parse(dataStr) });
          }
        }
      }
    })().catch(() => {});

    const waitSse = async (pred, desc, ms = 8000) => {
      const start = Date.now();
      while (Date.now() - start < ms) {
        const found = sseMessages.find(pred);
        if (found) return found;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error(`SSE timeout waiting for ${desc}`);
    };

    await waitSse((m) => m.event === 'init' && m.data.state?.sim_status === 'IDLE', 'SSE init');
    console.log('PASS: TEST 11 - SSE init & state snapshot received');

    // Validation tests
    const badCap = await api('/api/simulation/config', 'POST', { capacity: 2 });
    assert.equal(badCap.status, 400);
    const badStep = await api('/api/simulation/step', 'POST', { target: 'invalid' });
    assert.equal(badStep.status, 400);

    // Configure & run a full cycle
    const cfg = await api('/api/simulation/config', 'POST', {
      capacity: 4,
      max_items: 6,
      producer_delay_ms: 25,
      consumer_delay_ms: 45,
      cs_delay_ms: 5
    });
    assert.equal(cfg.status, 200);

    await api('/api/simulation/start', 'POST');
    await waitSse(
      (m) => m.event === 'STATE' && m.data.sim_status === 'COMPLETED' && m.data.total_consumed === 6,
      'SIM_COMPLETED'
    );
    console.log('PASS: TEST 12 - Live synchronization values and SSE event logs verified');

    // Step mode via REST
    await api('/api/simulation/reset', 'POST');
    await waitSse(
      (m) => m.event === 'STATE' && m.data.sim_status === 'IDLE' && m.data.total_produced === 0,
      'IDLE after reset'
    );
    await api('/api/simulation/step-mode', 'POST', { enabled: true });
    await api('/api/simulation/step', 'POST', { target: 'producer' });
    await waitSse(
      (m) => m.event === 'EVENT' && m.data.message.includes('Producer created ITEM-001'),
      'Step Producer created ITEM-001'
    );
    console.log('PASS: Step mode via HTTP REST + SSE');

    // Race condition demo via REST
    await api('/api/race-demo', 'POST', { use_mutex: false, threads: 4, iterations: 40000 });
    const unsync = await waitSse(
      (m) => m.event === 'RACE_DEMO_RESULT' && m.data.use_mutex === false,
      'Race demo unsync'
    );
    assert.ok(unsync.data.lost_updates > 0, `Expected lost updates, got ${unsync.data.lost_updates}`);

    await api('/api/race-demo', 'POST', { use_mutex: true, threads: 4, iterations: 40000 });
    const sync = await waitSse(
      (m) => m.event === 'RACE_DEMO_RESULT' && m.data.use_mutex === true,
      'Race demo sync'
    );
    assert.equal(sync.data.lost_updates, 0);
    console.log('PASS: Race condition demo via HTTP REST + SSE');

    // Clear visible log
    const clr = await api('/api/events/clear', 'POST');
    assert.equal(clr.status, 200);
    const stAfterClear = await api('/api/state');
    assert.equal(stAfterClear.data.events.length, 0);
    console.log('PASS: Clear visible event log without resetting simulation');

    // Verify /api/source returns live C files
    const srcRes = await api('/api/source');
    assert.equal(srcRes.status, 200);
    assert.ok(srcRes.data.files['synchronization.c'].includes('pthread_mutex_lock'));
    assert.ok(srcRes.data.files['main.c'].includes('setvbuf'));
    console.log('PASS: /api/source serves actual C engine source files');

    // Verify serving built frontend HTML at /
    const htmlRes = await fetch(`${BASE}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Producer–Consumer Simulator'));
    console.log('PASS: Built React frontend served cleanly by Express');

    assert.equal(stderr, '', `Unexpected backend stderr: ${stderr}`);
    console.log('\nALL BACKEND + FRONTEND INTEGRATION TESTS PASSED!');
  } finally {
    abortCtrl.abort();
    if (sseTask) await sseTask;
    serverProc.kill('SIGTERM');
    await new Promise((r) => {
      serverProc.once('exit', r);
      setTimeout(r, 2500);
    });
  }
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
