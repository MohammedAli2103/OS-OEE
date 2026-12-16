import { useState } from 'react';
import { ChevronDown, ChevronUp, Gauge, Info } from 'lucide-react';
import { TermTooltip } from './TermTooltip';

export function SemaphoreLearningPanel({ simState }) {
  const [showNote, setShowNote] = useState(false);

  const capacity = simState?.capacity ?? 5;
  const occupied = simState?.buffer_count ?? 0;
  const sync = simState?.sync ?? {};
  const emptyLogical = sync.empty_sem_logical ?? capacity - occupied;
  const fullLogical = sync.full_sem_logical ?? occupied;
  const emptyOs = sync.empty_sem_os ?? emptyLogical;
  const fullOs = sync.full_sem_os ?? fullLogical;

  return (
    <section className="panel sem-learn-panel">
      <div className="panel-header">
        <div className="panel-title">
          <Gauge size={18} className="text-violet" />
          <h2>Semaphore Learning Panel</h2>
        </div>
        <div className="sem-formula mono">
          Empty ({emptyLogical}) = Capacity ({capacity}) − Occupied ({occupied}) &nbsp;|&nbsp; Full ({fullLogical}) = Occupied ({occupied})
        </div>
      </div>

      <div className="sem-learn-grid">
        <div className="sem-learn-card sem-learn-empty">
          <div className="sem-learn-top">
            <div>
              <h3>
                <TermTooltip
                  label="EMPTY SEMAPHORE (empty_sem)"
                  tip="Counting semaphore initialized to buffer capacity. Producer waits on it before inserting."
                />
              </h3>
              <span className="mono text-muted">Raw OS sem_getvalue(): {emptyOs}</span>
            </div>
            <span className="sem-huge-num text-producer">{emptyLogical}</span>
          </div>
          <ul className="sem-bullets">
            <li>
              <strong>Meaning:</strong> Number of empty buffer slots currently available for Producer.
            </li>
            <li>
              <strong>Why it changes:</strong> Decreases when Producer claims a slot (<code>sem_wait</code>); increases
              when Consumer removes an item (<code>sem_post</code>).
            </li>
            <li>
              <strong>When Producer waits:</strong> When <code>empty_sem == 0</code> (buffer is full), Producer blocks
              until Consumer frees a slot.
            </li>
          </ul>
        </div>

        <div className="sem-learn-card sem-learn-full">
          <div className="sem-learn-top">
            <div>
              <h3>
                <TermTooltip
                  label="FULL SEMAPHORE (full_sem)"
                  tip="Counting semaphore initialized to 0. Consumer waits on it before removing an item."
                />
              </h3>
              <span className="mono text-muted">Raw OS sem_getvalue(): {fullOs}</span>
            </div>
            <span className="sem-huge-num text-consumer">{fullLogical}</span>
          </div>
          <ul className="sem-bullets">
            <li>
              <strong>Meaning:</strong> Number of filled buffer slots ready for Consumer to pick up.
            </li>
            <li>
              <strong>Why it changes:</strong> Increases when Producer inserts an item (<code>sem_post</code>);
              decreases when Consumer claims an item (<code>sem_wait</code>).
            </li>
            <li>
              <strong>When Consumer waits:</strong> When <code>full_sem == 0</code> (buffer is empty), Consumer blocks
              until Producer adds an item.
            </li>
          </ul>
        </div>
      </div>

      <button className="expand-toggle" onClick={() => setShowNote((v) => !v)}>
        <Info size={14} />
        <span>Why distinguish Logical Counts from OS sem_getvalue()?</span>
        {showNote ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {showNote && (
        <div className="expand-body">
          In POSIX C, <code>sem_getvalue()</code> returns the instantaneous library/kernel semaphore counter—which can
          be <code>0</code> (or negative on some OSes) when threads are blocked waiting, and differs from{' '}
          <code>capacity - occupied</code> during the brief window between <code>sem_wait(&amp;empty_sem)</code> and{' '}
          <code>INSERT_BUFFER</code>. Maintaining atomic logical counters under <code>buffer_mutex</code> ensures
          accurate buffer telemetry without misrepresenting OS semaphore internals.
        </div>
      )}
    </section>
  );
}
