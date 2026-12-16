import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export class EngineManager {
  constructor() {
    this.proc = null;
    this.rl = null;
    this.starting = false;
    this.shuttingDown = false;
    this.latestState = null;
    this.eventHistory = [];
    this.raceHistory = [];
    this.maxEvents = 400;
    this.clients = new Set();
    this.engineStatus = {
      running: false,
      pid: null,
      binaryPath: this.resolveBinaryPath(),
      lastExitCode: null,
      lastError: null
    };
  }

  resolveBinaryPath() {
    const exeName = process.platform === 'win32' ? 'sync_engine.exe' : 'sync_engine';
    return path.join(ROOT_DIR, 'engine', exeName);
  }

  start() {
    if (this.proc || this.starting) {
      return { alreadyRunning: true, pid: this.proc?.pid ?? null };
    }

    const binPath = this.resolveBinaryPath();
    this.engineStatus.binaryPath = binPath;
    if (!fs.existsSync(binPath)) {
      const err = `C engine binary not found at ${binPath}. Run scripts/build.ps1 or scripts/build.sh first.`;
      this.engineStatus.lastError = err;
      throw new Error(err);
    }

    this.starting = true;
    this.shuttingDown = false;
    this.engineStatus.lastError = null;
    this.engineStatus.lastExitCode = null;

    const child = spawn(binPath, [], {
      cwd: path.dirname(binPath),
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.proc = child;
    this.engineStatus.running = true;
    this.engineStatus.pid = child.pid;
    this.starting = false;

    this.rl = readline.createInterface({ input: child.stdout });
    this.rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const msg = JSON.parse(trimmed);
        this.handleEngineMessage(msg);
      } catch (err) {
        this.broadcast('ENGINE_STATUS', {
          ...this.engineStatus,
          parseError: `Malformed JSON from C engine: ${err.message}`
        });
      }
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (!text) return;
      this.engineStatus.lastError = text;
      this.broadcast('EVENT', {
        type: 'EVENT',
        seq: Date.now(),
        timestamp_ms: Date.now(),
        category: 'ERROR',
        actor: 'SYSTEM',
        message: 'C Engine stderr output',
        detail: text,
        step_explanation: ''
      });
    });

    child.on('error', (err) => {
      this.engineStatus.running = false;
      this.engineStatus.pid = null;
      this.engineStatus.lastError = err.message;
      this.proc = null;
      this.broadcast('ENGINE_STATUS', this.engineStatus);
    });

    child.on('exit', (code, signal) => {
      if (this.rl) {
        this.rl.close();
        this.rl = null;
      }
      this.proc = null;
      this.engineStatus.running = false;
      this.engineStatus.pid = null;
      this.engineStatus.lastExitCode = code;
      if (!this.shuttingDown && code !== 0) {
        this.engineStatus.lastError = `C engine exited unexpectedly (code=${code}, signal=${signal})`;
      }
      this.broadcast('ENGINE_STATUS', this.engineStatus);
    });

    this.broadcast('ENGINE_STATUS', this.engineStatus);
    return { started: true, pid: child.pid };
  }

  handleEngineMessage(msg) {
    if (msg.type === 'STATE') {
      this.latestState = msg;
      this.broadcast('STATE', msg);
    } else if (msg.type === 'EVENT') {
      this.eventHistory.push(msg);
      if (this.eventHistory.length > this.maxEvents) {
        this.eventHistory.shift();
      }
      this.broadcast('EVENT', msg);
    } else if (msg.type === 'RACE_DEMO_RESULT') {
      this.raceHistory.unshift(msg);
      if (this.raceHistory.length > 20) {
        this.raceHistory.pop();
      }
      this.broadcast('RACE_DEMO_RESULT', msg);
    }
  }

  sendCommand(cmdObj) {
    if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed || !this.engineStatus.running) {
      throw new Error('C synchronization engine is not running');
    }
    const payload = JSON.stringify(cmdObj) + '\n';
    this.proc.stdin.write(payload);
  }

  async stop() {
    if (!this.proc) return;
    this.shuttingDown = true;
    const child = this.proc;

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      child.once('exit', done);

      try {
        if (!child.stdin.destroyed) {
          child.stdin.write(JSON.stringify({ cmd: 'SHUTDOWN' }) + '\n');
        }
      } catch {
        // Ignore pipe write errors during shutdown
      }

      setTimeout(() => {
        if (!settled && this.proc) {
          try {
            child.kill('SIGTERM');
          } catch {
            // Ignore
          }
        }
      }, 1500);

      setTimeout(() => {
        if (!settled && this.proc) {
          try {
            child.kill('SIGKILL');
          } catch {
            // Ignore
          }
          done();
        }
      }, 2800);
    });
  }

  async restart() {
    await this.stop();
    this.eventHistory = [];
    return this.start();
  }

  clearVisibleEvents() {
    this.eventHistory = [];
  }

  addSseClient(res) {
    this.clients.add(res);
    const initPayload = {
      state: this.latestState,
      events: this.eventHistory,
      raceHistory: this.raceHistory,
      engineStatus: this.engineStatus
    };
    res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);
  }

  removeSseClient(res) {
    this.clients.delete(res);
  }

  broadcast(eventName, data) {
    const serialized = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(serialized);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  getSnapshot() {
    return {
      state: this.latestState,
      events: this.eventHistory,
      raceHistory: this.raceHistory,
      engineStatus: this.engineStatus
    };
  }
}
