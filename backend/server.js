import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineManager } from './engineManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIST = path.resolve(__dirname, '..', 'frontend', 'dist');

const PORT = Number(process.env.PORT) || 4000;
const app = express();
const engine = new EngineManager();

app.use(cors());
app.use(express.json());

function ensureEngineRunning(res) {
  if (!engine.engineStatus.running) {
    res.status(503).json({
      error: 'C synchronization engine is not running',
      engineStatus: engine.engineStatus
    });
    return false;
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engineRunning: engine.engineStatus.running,
    pid: engine.engineStatus.pid,
    simStatus: engine.latestState?.sim_status ?? 'UNKNOWN',
    sseClients: engine.clients.size
  });
});

app.get('/api/state', (_req, res) => {
  res.json(engine.getSnapshot());
});

app.get('/api/source', (_req, res) => {
  try {
    const engineDir = path.resolve(__dirname, '..', 'engine');
    const files = {
      'synchronization.h': fs.readFileSync(path.join(engineDir, 'synchronization.h'), 'utf8'),
      'synchronization.c': fs.readFileSync(path.join(engineDir, 'synchronization.c'), 'utf8'),
      'main.c': fs.readFileSync(path.join(engineDir, 'main.c'), 'utf8')
    };
    res.json({ ok: true, files });
  } catch (err) {
    res.status(500).json({ error: `Failed to read C source files: ${err.message}` });
  }
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  engine.addSseClient(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    engine.removeSseClient(res);
  });
});

app.post('/api/simulation/start', (_req, res) => {
  if (!ensureEngineRunning(res)) return;
  engine.sendCommand({ cmd: 'START' });
  res.json({ ok: true, cmd: 'START' });
});

app.post('/api/simulation/pause', (_req, res) => {
  if (!ensureEngineRunning(res)) return;
  engine.sendCommand({ cmd: 'PAUSE' });
  res.json({ ok: true, cmd: 'PAUSE' });
});

app.post('/api/simulation/resume', (_req, res) => {
  if (!ensureEngineRunning(res)) return;
  engine.sendCommand({ cmd: 'RESUME' });
  res.json({ ok: true, cmd: 'RESUME' });
});

app.post('/api/simulation/reset', (_req, res) => {
  if (!ensureEngineRunning(res)) return;
  engine.sendCommand({ cmd: 'RESET' });
  res.json({ ok: true, cmd: 'RESET' });
});

app.post('/api/simulation/step', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  const target = req.body?.target ?? 'auto';
  if (!['auto', 'producer', 'consumer'].includes(target)) {
    return res.status(400).json({ error: 'target must be auto, producer, or consumer' });
  }
  engine.sendCommand({ cmd: 'STEP', target });
  return res.json({ ok: true, cmd: 'STEP', target });
});

app.post('/api/simulation/step-mode', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  if (typeof req.body?.enabled !== 'boolean') {
    return res.status(400).json({ error: 'enabled must be a boolean' });
  }
  engine.sendCommand({ cmd: 'SET_STEP_MODE', enabled: req.body.enabled });
  return res.json({ ok: true, cmd: 'SET_STEP_MODE', enabled: req.body.enabled });
});

app.post('/api/simulation/config', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  const body = req.body || {};
  const cmd = { cmd: 'SET_CONFIG' };
  let hasField = false;

  if (body.capacity !== undefined) {
    const cap = Number(body.capacity);
    if (!Number.isInteger(cap) || cap < 3 || cap > 10) {
      return res.status(400).json({ error: 'Buffer capacity must be an integer between 3 and 10' });
    }
    const st = engine.latestState;
    const safeToResize =
      !st ||
      ((st.sim_status === 'IDLE' || st.sim_status === 'STOPPED' || st.sim_status === 'COMPLETED') &&
        st.buffer_count === 0);
    if (!safeToResize) {
      return res.status(409).json({
        error: 'Buffer capacity can only be changed when simulation is stopped/idle/completed and buffer is empty'
      });
    }
    cmd.capacity = cap;
    hasField = true;
  }

  if (body.max_items !== undefined) {
    const maxItems = Number(body.max_items);
    if (!Number.isInteger(maxItems) || maxItems < 0 || maxItems > 500) {
      return res.status(400).json({ error: 'max_items must be an integer between 0 (unlimited) and 500' });
    }
    cmd.max_items = maxItems;
    hasField = true;
  }

  if (body.producer_delay_ms !== undefined) {
    const d = Number(body.producer_delay_ms);
    if (!Number.isInteger(d) || d < 0 || d > 10000) {
      return res.status(400).json({ error: 'producer_delay_ms must be an integer between 0 and 10000' });
    }
    cmd.producer_delay_ms = d;
    hasField = true;
  }

  if (body.consumer_delay_ms !== undefined) {
    const d = Number(body.consumer_delay_ms);
    if (!Number.isInteger(d) || d < 0 || d > 10000) {
      return res.status(400).json({ error: 'consumer_delay_ms must be an integer between 0 and 10000' });
    }
    cmd.consumer_delay_ms = d;
    hasField = true;
  }

  if (body.cs_delay_ms !== undefined) {
    const d = Number(body.cs_delay_ms);
    if (!Number.isInteger(d) || d < 0 || d > 2000) {
      return res.status(400).json({ error: 'cs_delay_ms must be an integer between 0 and 2000' });
    }
    cmd.cs_delay_ms = d;
    hasField = true;
  }

  if (!hasField) {
    return res.status(400).json({ error: 'No valid configuration fields provided' });
  }

  engine.sendCommand(cmd);
  return res.json({ ok: true, applied: cmd });
});

app.post('/api/producer', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  const action = req.body?.action;
  if (!['start', 'pause', 'resume', 'enable', 'disable'].includes(action)) {
    return res.status(400).json({ error: 'action must be start, pause, resume, enable, or disable' });
  }
  engine.sendCommand({ cmd: 'PRODUCER_CONTROL', action });
  return res.json({ ok: true, actor: 'producer', action });
});

app.post('/api/consumer', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  const action = req.body?.action;
  if (!['start', 'pause', 'resume', 'enable', 'disable'].includes(action)) {
    return res.status(400).json({ error: 'action must be start, pause, resume, enable, or disable' });
  }
  engine.sendCommand({ cmd: 'CONSUMER_CONTROL', action });
  return res.json({ ok: true, actor: 'consumer', action });
});

app.post('/api/race-demo', (req, res) => {
  if (!ensureEngineRunning(res)) return;
  const useMutex = Boolean(req.body?.use_mutex);
  const threads = req.body?.threads !== undefined ? Number(req.body.threads) : 4;
  const iterations = req.body?.iterations !== undefined ? Number(req.body.iterations) : 50000;

  if (!Number.isInteger(threads) || threads < 2 || threads > 8) {
    return res.status(400).json({ error: 'threads must be an integer between 2 and 8' });
  }
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 500000) {
    return res.status(400).json({ error: 'iterations must be an integer between 1000 and 500000' });
  }

  engine.sendCommand({
    cmd: 'RUN_RACE_DEMO',
    use_mutex: useMutex,
    threads,
    iterations
  });
  return res.json({ ok: true, use_mutex: useMutex, threads, iterations });
});

app.post('/api/events/clear', (_req, res) => {
  engine.clearVisibleEvents();
  res.json({ ok: true });
});

app.post('/api/engine/restart', async (_req, res) => {
  try {
    const info = await engine.restart();
    res.json({ ok: true, ...info });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Serve built React frontend in production if available */
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  return res.status(500).json({ error: err.message || 'Internal server error' });
});

try {
  engine.start();
} catch (err) {
  console.error('[Backend] Failed to start C engine:', err.message);
}

const server = app.listen(PORT, () => {
  console.log(`Producer-Consumer Backend listening on http://localhost:${PORT}`);
});

let shuttingDown = false;
async function gracefulExit() {
  if (shuttingDown) return;
  shuttingDown = true;
  await engine.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000);
}

process.on('SIGINT', gracefulExit);
process.on('SIGTERM', gracefulExit);
