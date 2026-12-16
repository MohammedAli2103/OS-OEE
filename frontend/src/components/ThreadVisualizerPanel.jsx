import { GitBranch, Info } from 'lucide-react';
import { getStateTone } from '../utils/formatters';

const LIFECYCLE_STATES = ['CREATED', 'RUNNING', 'WAITING', 'BLOCKED', 'PAUSED', 'COMPLETED'];

function explainThreadState(name, thread) {
  const st = thread?.state ?? 'IDLE';
  switch (st) {
    case 'CREATED':
      return `${name} was just created via pthread_create() and is entering its worker function.`;
    case 'RUNNING':
      return `${name} is actively scheduled on a CPU core executing ${thread?.current_op || 'work'}.`;
    case 'WAITING':
      return thread?.wait_reason || `${name} is waiting at the Guided Execution step gate (step_cond).`;
    case 'BLOCKED':
      return thread?.wait_reason || `${name} is suspended by the OS inside sem_wait() or pthread_mutex_lock().`;
    case 'PAUSED':
      return `${name} was paused by the user and is sleeping safely on ctrl_cond outside the critical section.`;
    case 'COMPLETED':
      return `${name} finished all required work and exited cleanly.`;
    case 'DISABLED':
      return `${name} is temporarily disabled by the user.`;
    default:
      return `${name} has not started yet (press Start Simulation or Step).`;
  }
}

export function ThreadVisualizerPanel({ simState }) {
  const prod = simState?.producer ?? {};
  const cons = simState?.consumer ?? {};

  const renderRow = (label, toneClass, thread) => {
    const activeState = thread.state ?? 'IDLE';
    return (
      <div className="tv-thread-card">
        <div className="tv-head">
          <strong className={toneClass}>{label}</strong>
          <span className={`status-badge ${getStateTone(activeState)}`}>{activeState}</span>
        </div>
        <div className="tv-states-strip">
          {LIFECYCLE_STATES.map((st) => (
            <span
              key={st}
              className={`tv-state-node ${activeState === st ? `tv-active ${getStateTone(st)}` : ''}`}
            >
              {st}
            </span>
          ))}
        </div>
        <p className="tv-explain">{explainThreadState(label, thread)}</p>
      </div>
    );
  };

  return (
    <section className="panel thread-viz-panel">
      <div className="panel-header">
        <div className="panel-title">
          <GitBranch size={18} className="text-producer" />
          <h2>Thread Execution Visualizer (OS Lifecycle)</h2>
        </div>
        <span className="pill-badge tone-indigo">Concurrent Preemptive Scheduling</span>
      </div>

      <div className="tv-grid">
        {renderRow('Producer Thread', 'text-producer', prod)}
        {renderRow('Consumer Thread', 'text-consumer', cons)}
      </div>

      <div className="sem-note">
        <Info size={14} />
        <span>
          <strong>Concurrency Note:</strong> Because Producer and Consumer are real OS <code>pthread_t</code> threads,
          the OS scheduler switches between them unpredictably—so the exact interleaving order changes between runs,
          while semaphores and mutexes guarantee correctness every time.
        </span>
      </div>
    </section>
  );
}
