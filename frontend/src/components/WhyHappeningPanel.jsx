import { HelpCircle, Sparkles } from 'lucide-react';
import { formatTimeMs, getCategoryTone } from '../utils/formatters';

function buildWhyDetails(simState, latestEvent) {
  const count = simState?.buffer_count ?? 0;
  const capacity = simState?.capacity ?? 5;
  const prod = simState?.producer ?? {};
  const cons = simState?.consumer ?? {};
  const sync = simState?.sync ?? {};

  if (!latestEvent) {
    return {
      happened: 'Simulation is initialized and ready.',
      thread: 'SYSTEM',
      why: 'Both POSIX threads are idle. Semaphores are initialized to empty = capacity and full = 0.',
      concept: 'Initialization (sem_init & pthread_mutex_init)',
      next: 'Click "Start Simulation" for continuous execution, or click "Step Producer" in Guided Execution.'
    };
  }

  let why = latestEvent.step_explanation || latestEvent.detail || 'Executed synchronized C operation.';
  let next = latestEvent.next_step_hint || '';

  if (prod.state === 'BLOCKED') {
    why =
      prod.wait_reason ||
      `Producer tried to insert when buffer was full (${count}/${capacity}), so sem_wait(&empty_sem) suspended Producer until Consumer frees a slot.`;
    next = 'Consumer must remove an item and call sem_post(&empty_sem) to wake Producer.';
  } else if (cons.state === 'BLOCKED') {
    why =
      cons.wait_reason ||
      'Consumer tried to access the buffer, but full_sem was 0 (no items available). Therefore sem_wait(&full_sem) blocks Consumer until Producer inserts an item.';
    next = 'Producer must insert an item and call sem_post(&full_sem) to wake Consumer.';
  } else if (sync.mutex_locked) {
    next = `${sync.mutex_owner} is inside the Critical Section and will call pthread_mutex_unlock(&buffer_mutex) next.`;
  } else if (!next) {
    next = `Next queued operations — Producer: ${prod.current_op || 'IDLE'}, Consumer: ${cons.current_op || 'IDLE'}.`;
  }

  return {
    happened: latestEvent.message,
    thread: latestEvent.actor || 'SYSTEM',
    why,
    concept: latestEvent.os_concept || latestEvent.category,
    next
  };
}

export function WhyHappeningPanel({ simState, events }) {
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const info = buildWhyDetails(simState, latestEvent);

  return (
    <section className="panel why-panel">
      <div className="panel-header">
        <div className="panel-title">
          <HelpCircle size={18} className="text-cyan" />
          <h2>Why Is This Happening?</h2>
        </div>
        {latestEvent && (
          <div className="why-meta">
            <span className={`cat-tag ${getCategoryTone(latestEvent.category)}`}>
              {latestEvent.category}
            </span>
            <span className="mono text-muted">{formatTimeMs(latestEvent.timestamp_ms)}</span>
          </div>
        )}
      </div>

      <div className="why-grid">
        <div className="why-item">
          <span className="why-label">What Just Happened</span>
          <p className="why-text-strong">{info.happened}</p>
        </div>
        <div className="why-item">
          <span className="why-label">Which Thread</span>
          <p className="mono">{info.thread}</p>
        </div>
        <div className="why-item">
          <span className="why-label">OS Concept Involved</span>
          <p className="text-violet">{info.concept}</p>
        </div>
        <div className="why-item why-item-wide">
          <span className="why-label">Why Did It Happen?</span>
          <p>{info.why}</p>
        </div>
        <div className="why-item why-item-wide why-next">
          <span className="why-label">
            <Sparkles size={12} className="text-amber" /> What Happens Next
          </span>
          <p>{info.next}</p>
        </div>
      </div>
    </section>
  );
}
