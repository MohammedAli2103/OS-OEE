import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import readline from 'node:readline';

const ENGINE_PATH = path.resolve('engine', process.platform === 'win32' ? 'sync_engine.exe' : 'sync_engine');

class EngineHarness {
  constructor() {
    this.proc = spawn(ENGINE_PATH, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.messages = [];
    this.latestState = null;
    this.waiters = [];

    const rl = readline.createInterface({ input: this.proc.stdout });
    rl.on('line', (line) => {
      if (!line.trim()) return;
      const msg = JSON.parse(line);
      this.messages.push(msg);
      if (msg.type === 'STATE') {
        this.latestState = msg;
      }
      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const w = this.waiters[i];
        if (w.predicate(msg, this.messages, this.latestState)) {
          this.waiters.splice(i, 1);
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });

    this.stderr = '';
    this.proc.stderr.on('data', (d) => {
      this.stderr += d.toString();
    });
  }

  send(obj) {
    this.proc.stdin.write(JSON.stringify(obj) + '\n');
  }

  waitFor(predicate, timeoutMs = 8000, desc = 'condition') {
    for (const msg of this.messages) {
      if (predicate(msg, this.messages, this.latestState)) {
        return Promise.resolve(msg);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.resolve === resolve);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Timeout waiting for ${desc}. Latest state: ${JSON.stringify(this.latestState)}`));
      }, timeoutMs);
      this.waiters.push({ predicate, resolve, timer });
    });
  }

  waitForNew(predicate, timeoutMs = 8000, desc = 'new condition') {
    const startIdx = this.messages.length;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.resolve === resolve);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Timeout waiting for new ${desc}. Latest state: ${JSON.stringify(this.latestState)}`));
      }, timeoutMs);
      this.waiters.push({
        predicate: (msg, all, state) => {
          const idx = all.lastIndexOf(msg);
          return idx >= startIdx && predicate(msg, all, state);
        },
        resolve,
        timer
      });
    });
  }

  async close() {
    const exitPromise = new Promise((resolve) => {
      if (this.proc.exitCode !== null) return resolve(this.proc.exitCode);
      this.proc.once('exit', (code) => resolve(code));
    });
    this.send({ cmd: 'SHUTDOWN' });
    const code = await Promise.race([
      exitPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('Shutdown timeout')), 3000))
    ]);
    assert.equal(code, 0, 'Engine should exit cleanly with code 0');
    assert.equal(this.stderr, '', 'Engine stderr should be empty');
  }
}

function verifyNoOverflowUnderflowDuplicates(messages, expectedTotal) {
  const states = messages.filter((m) => m.type === 'STATE');
  for (const s of states) {
    assert.ok(s.buffer_count >= 0, `Buffer underflow detected: ${s.buffer_count}`);
    assert.ok(s.buffer_count <= s.capacity, `Buffer overflow detected: ${s.buffer_count} > ${s.capacity}`);
    assert.equal(s.sync.empty_sem_logical, s.capacity - s.buffer_count);
    assert.equal(s.sync.full_sem_logical, s.buffer_count);
  }
  const consumedEvents = messages.filter(
    (m) => m.type === 'EVENT' && m.category === 'CONSUMER' && m.message.startsWith('Consumer consumed ITEM-')
  );
  const items = consumedEvents.map((e) => e.message.replace('Consumer consumed ', ''));
  const unique = new Set(items);
  assert.equal(unique.size, items.length, 'Duplicate consumption detected!');
  if (expectedTotal !== undefined) {
    assert.equal(items.length, expectedTotal, `Expected ${expectedTotal} consumed items, got ${items.length}`);
  }
}

async function runTests() {
  const results = [];
  const record = (name, fn) => async () => {
    const t0 = Date.now();
    await fn();
    const dt = Date.now() - t0;
    console.log(`PASS: ${name} (${dt}ms)`);
    results.push({ name, passed: true, ms: dt });
  };

  // TEST 1 & 9: Normal production/consumption + max_items
  await record('TEST 1 & 9: Normal production & consumption with max_items=10', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 5, max_items: 10, producer_delay_ms: 15, consumer_delay_ms: 15, cs_delay_ms: 5 });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000, 'SIM_COMPLETED');
    assert.equal(h.latestState.total_produced, 10);
    assert.equal(h.latestState.total_consumed, 10);
    assert.equal(h.latestState.buffer_count, 0);
    verifyNoOverflowUnderflowDuplicates(h.messages, 10);
    await h.close();
  })();

  // TEST 2 & 4: Producer faster than consumer -> buffer becomes full and producer waits
  await record('TEST 2 & 4: Producer faster than consumer + full buffer wait', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 3, max_items: 7, producer_delay_ms: 5, consumer_delay_ms: 90, cs_delay_ms: 5 });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000, 'SIM_COMPLETED');
    const fullWait = h.messages.some(
      (m) => m.type === 'EVENT' && m.category === 'WAITING' && m.message.includes('buffer is full')
    );
    assert.ok(fullWait, 'Expected Producer blocked on full buffer event');
    verifyNoOverflowUnderflowDuplicates(h.messages, 7);
    await h.close();
  })();

  // TEST 3 & 5: Consumer faster than producer -> buffer becomes empty and consumer waits
  await record('TEST 3 & 5: Consumer faster than producer + empty buffer wait', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 5, max_items: 6, producer_delay_ms: 90, consumer_delay_ms: 5, cs_delay_ms: 5 });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000, 'SIM_COMPLETED');
    const emptyWait = h.messages.some(
      (m) => m.type === 'EVENT' && m.category === 'WAITING' && m.message.includes('buffer is empty')
    );
    assert.ok(emptyWait, 'Expected Consumer blocked on empty buffer event');
    verifyNoOverflowUnderflowDuplicates(h.messages, 6);
    await h.close();
  })();

  // TEST 6: Pause and Resume
  await record('TEST 6: Pause and Resume', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 5, max_items: 8, producer_delay_ms: 35, consumer_delay_ms: 35, cs_delay_ms: 5 });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.total_produced >= 2);
    h.send({ cmd: 'PAUSE' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'PAUSED');
    const pausedProduced = h.latestState.total_produced;
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(h.latestState.total_produced - pausedProduced <= 1, 'Producer should pause promptly');
    h.send({ cmd: 'RESUME' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000, 'COMPLETED after resume');
    assert.equal(h.latestState.total_produced, 8);
    assert.equal(h.latestState.total_consumed, 8);
    await h.close();
  })();

  // TEST 7: Reset and Restart
  await record('TEST 7: Reset and Restart', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 4, max_items: 10, producer_delay_ms: 20, consumer_delay_ms: 40, cs_delay_ms: 5 });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.total_produced >= 3);
    h.send({ cmd: 'RESET' });
    await h.waitForNew(
      (m) => m.type === 'STATE' && m.sim_status === 'IDLE' && m.total_produced === 0 && m.total_consumed === 0 && m.buffer_count === 0,
      8000,
      'IDLE after RESET'
    );
    assert.equal(h.latestState.sync.empty_sem_logical, 4);
    assert.equal(h.latestState.sync.full_sem_logical, 0);
    // Restart cleanly
    h.send({ cmd: 'SET_CONFIG', max_items: 5 });
    h.send({ cmd: 'START' });
    await h.waitForNew((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000, 'restart completed');
    assert.equal(h.latestState.total_produced, 5);
    assert.equal(h.latestState.total_consumed, 5);
    await h.close();
  })();

  // TEST 8: Different buffer capacities + invalid settings
  await record('TEST 8: Buffer capacity reconfiguration (3 and 10) + validation', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 2 });
    await h.waitFor((m) => m.type === 'EVENT' && m.category === 'ERROR' && m.message.includes('Invalid buffer capacity'));
    h.send({ cmd: 'SET_CONFIG', capacity: 10, max_items: 12, producer_delay_ms: 5, consumer_delay_ms: 20, cs_delay_ms: 2 });
    await h.waitFor((m) => m.type === 'STATE' && m.capacity === 10 && m.sync.empty_sem_logical === 10);
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.total_produced >= 2);
    // Attempt resize while running -> must reject
    h.send({ cmd: 'SET_CONFIG', capacity: 4 });
    await h.waitFor((m) => m.type === 'EVENT' && m.category === 'ERROR' && m.message.includes('Cannot resize buffer'));
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'COMPLETED', 10000);
    assert.equal(h.latestState.total_produced, 12);
    assert.equal(h.latestState.total_consumed, 12);
    await h.close();
  })();

  // TEST 10: Graceful shutdown while threads are blocked on empty/full
  await record('TEST 10: Graceful shutdown while consumer blocked on empty buffer', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 5, max_items: 0, producer_delay_ms: 2000, consumer_delay_ms: 10, cs_delay_ms: 0 });
    h.send({ cmd: 'PRODUCER_CONTROL', action: 'disable' });
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.consumer.state === 'BLOCKED');
    await h.close();
  })();

  // TEST 13: Step-by-step execution
  await record('TEST 13: Step-by-step execution', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'SET_CONFIG', capacity: 3, max_items: 2, producer_delay_ms: 500, consumer_delay_ms: 500, cs_delay_ms: 0 });
    h.send({ cmd: 'SET_STEP_MODE', enabled: true });
    await h.waitFor((m) => m.type === 'STATE' && m.step_mode === true);
    h.send({ cmd: 'START' });
    await h.waitFor((m) => m.type === 'STATE' && m.sim_status === 'STEP');

    // Step Producer through PRODUCE_ITEM -> WAIT_EMPTY -> LOCK_MUTEX -> INSERT_BUFFER -> UNLOCK_MUTEX -> POST_FULL
    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'EVENT' && m.message.includes('Producer created ITEM-001'));

    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'EVENT' && m.message.includes('Producer acquired empty_sem'));

    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'STATE' && m.sync.mutex_locked === true && m.sync.mutex_owner === 'PRODUCER');

    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'STATE' && m.buffer_count === 1 && m.in_index === 1);

    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'STATE' && m.sync.mutex_locked === false && m.sync.mutex_owner === 'NONE');

    h.send({ cmd: 'STEP', target: 'producer' });
    await h.waitForNew((m) => m.type === 'EVENT' && m.message.includes('Producer posted full_sem'));

    // Now step Consumer once and verify it acquires full_sem
    h.send({ cmd: 'STEP', target: 'consumer' });
    await h.waitForNew((m) => m.type === 'EVENT' && m.message.includes('Consumer acquired full_sem'));

    await h.close();
  })();

  // TEST 14: Race condition educational demonstration
  await record('TEST 14: Race condition demo (unsynchronized vs mutex protected)', async () => {
    const h = new EngineHarness();
    await h.waitFor((m) => m.type === 'STATE');
    h.send({ cmd: 'RUN_RACE_DEMO', use_mutex: false, threads: 4, iterations: 50000 });
    const unsync = await h.waitForNew((m) => m.type === 'RACE_DEMO_RESULT' && m.use_mutex === false);
    assert.equal(unsync.expected, 200000);
    assert.ok(unsync.actual < unsync.expected, `Expected race condition lost updates, got actual=${unsync.actual}`);
    assert.ok(unsync.lost_updates > 0);

    h.send({ cmd: 'RUN_RACE_DEMO', use_mutex: true, threads: 4, iterations: 50000 });
    const sync = await h.waitForNew((m) => m.type === 'RACE_DEMO_RESULT' && m.use_mutex === true);
    assert.equal(sync.expected, 200000);
    assert.equal(sync.actual, 200000);
    assert.equal(sync.lost_updates, 0);
    await h.close();
  })();

  console.log(`\nALL ${results.length} C ENGINE TEST SUITES PASSED!`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
