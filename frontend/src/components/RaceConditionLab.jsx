import { useState } from 'react';
import { AlertTriangle, FlaskConical, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { formatTimeMs } from '../utils/formatters';

export function RaceConditionLab({ raceHistory, onRunRaceDemo }) {
  const [threads, setThreads] = useState(4);
  const [iterations, setIterations] = useState(50000);
  const [running, setRunning] = useState(false);

  const handleRun = async (mode) => {
    setRunning(true);
    try {
      if (mode === 'compare') {
        await onRunRaceDemo({ use_mutex: false, threads: Number(threads), iterations: Number(iterations) });
        await onRunRaceDemo({ use_mutex: true, threads: Number(threads), iterations: Number(iterations) });
      } else {
        await onRunRaceDemo({
          use_mutex: mode === 'sync',
          threads: Number(threads),
          iterations: Number(iterations)
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const latestUnsync = raceHistory.find((r) => r.use_mutex === false);
  const latestSync = raceHistory.find((r) => r.use_mutex === true);

  return (
    <section className="panel race-lab">
      <div className="panel-header">
        <div className="panel-title">
          <FlaskConical size={18} className="text-rose" />
          <h2>Race Condition Educational Demonstration Lab</h2>
        </div>
        <span className="pill-badge tone-amber">Isolated Safe C Pthread Experiment</span>
      </div>

      <p className="race-intro">
        This experiment spawns real OS <code>pthread_t</code> worker threads in the C engine to increment a shared{' '}
        <code>volatile long long</code> counter without touching the main Producer–Consumer bounded buffer. Compare
        unsynchronized concurrent read-modify-write access against <code>pthread_mutex_lock</code> protection.
      </p>

      <div className="race-controls">
        <div className="config-field">
          <label htmlFor="race-threads">Worker Threads (2–8)</label>
          <input
            id="race-threads"
            type="number"
            min={2}
            max={8}
            value={threads}
            onChange={(e) => setThreads(e.target.value)}
          />
        </div>
        <div className="config-field">
          <label htmlFor="race-iters">Increments / Thread</label>
          <input
            id="race-iters"
            type="number"
            min={1000}
            max={500000}
            step={5000}
            value={iterations}
            onChange={(e) => setIterations(e.target.value)}
          />
        </div>

        <button className="btn btn-danger-outline" disabled={running} onClick={() => handleRun('unsync')}>
          <ShieldAlert size={15} /> Run Unsynchronized (No Mutex)
        </button>
        <button className="btn btn-outline-consumer" disabled={running} onClick={() => handleRun('sync')}>
          <ShieldCheck size={15} /> Run Synchronized (With Mutex)
        </button>
        <button className="btn btn-primary" disabled={running} onClick={() => handleRun('compare')}>
          <Play size={15} /> Run Both &amp; Compare
        </button>
      </div>

      <div className="race-compare-grid">
        {/* Mode A: Synchronized */}
        <div className="race-card race-card-sync">
          <div className="race-card-head">
            <ShieldCheck size={18} className="text-consumer" />
            <h3>A. Synchronized Execution (Mutex Enabled)</h3>
          </div>
          {latestSync ? (
            <div className="race-stats">
              <div className="race-stat">
                <span>Expected Count</span>
                <strong className="mono">{latestSync.expected.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Actual Count</span>
                <strong className="mono text-consumer">{latestSync.actual.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Lost Updates</span>
                <strong className="mono text-consumer">{latestSync.lost_updates.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Duration</span>
                <strong className="mono">{latestSync.duration_ms} ms</strong>
              </div>
              <div className="race-bar-wrap">
                <div
                  className="race-bar race-bar-sync"
                  style={{ width: `${Math.min(100, (latestSync.actual / latestSync.expected) * 100)}%` }}
                />
              </div>
              <p className="race-explain">{latestSync.explanation}</p>
            </div>
          ) : (
            <div className="empty-state">Run the synchronized experiment to observe exact mutual exclusion.</div>
          )}
        </div>

        {/* Mode B: Unsynchronized */}
        <div className="race-card race-card-unsync">
          <div className="race-card-head">
            <AlertTriangle size={18} className="text-rose" />
            <h3>B. Unsynchronized Experiment (No Mutex)</h3>
          </div>
          {latestUnsync ? (
            <div className="race-stats">
              <div className="race-stat">
                <span>Expected Count</span>
                <strong className="mono">{latestUnsync.expected.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Actual Count</span>
                <strong className="mono text-rose">{latestUnsync.actual.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Lost Updates</span>
                <strong className="mono text-rose">{latestUnsync.lost_updates.toLocaleString()}</strong>
              </div>
              <div className="race-stat">
                <span>Duration</span>
                <strong className="mono">{latestUnsync.duration_ms} ms</strong>
              </div>
              <div className="race-bar-wrap">
                <div
                  className="race-bar race-bar-unsync"
                  style={{ width: `${Math.min(100, (latestUnsync.actual / latestUnsync.expected) * 100)}%` }}
                />
              </div>
              <p className="race-explain">{latestUnsync.explanation}</p>
            </div>
          ) : (
            <div className="empty-state">Run the unsynchronized experiment to observe lost updates from race conditions.</div>
          )}
        </div>
      </div>

      {raceHistory.length > 0 && (
        <div className="race-history">
          <h3>Recent Experiment Runs</h3>
          <div className="table-scroll">
            <table className="race-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Mode</th>
                  <th>Threads</th>
                  <th>Expected</th>
                  <th>Actual</th>
                  <th>Lost Updates</th>
                  <th>Time (ms)</th>
                </tr>
              </thead>
              <tbody>
                {raceHistory.map((r, i) => (
                  <tr key={`${r.timestamp_ms}-${i}`}>
                    <td className="mono">{formatTimeMs(r.timestamp_ms)}</td>
                    <td>
                      <span className={`status-badge ${r.use_mutex ? 'tone-green' : 'tone-rose'}`}>
                        {r.use_mutex ? 'Mutex Protected' : 'Unsynchronized'}
                      </span>
                    </td>
                    <td className="mono">{r.threads}</td>
                    <td className="mono">{r.expected.toLocaleString()}</td>
                    <td className="mono">{r.actual.toLocaleString()}</td>
                    <td className={`mono ${r.lost_updates > 0 ? 'text-rose' : 'text-consumer'}`}>
                      {r.lost_updates.toLocaleString()}
                    </td>
                    <td className="mono">{r.duration_ms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
