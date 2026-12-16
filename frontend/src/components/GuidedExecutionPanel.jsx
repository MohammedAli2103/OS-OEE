import { Footprints, Play, StepForward } from 'lucide-react';

const PRODUCER_STEPS = [
  { op: 'PRODUCE_ITEM', short: '1. Produce Item', desc: 'Generate ITEM-XXX outside CS' },
  { op: 'WAIT_EMPTY', short: '2. sem_wait(empty)', desc: 'Check/claim an empty slot' },
  { op: 'LOCK_MUTEX', short: '3. mutex_lock()', desc: 'Acquire exclusive buffer lock' },
  { op: 'INSERT_BUFFER', short: '4. Insert Slot', desc: 'Write item at buffer[in] & wrap in' },
  { op: 'UNLOCK_MUTEX', short: '5. mutex_unlock()', desc: 'Leave critical section' },
  { op: 'POST_FULL', short: '6. sem_post(full)', desc: 'Signal filled item to Consumer' }
];

const CONSUMER_STEPS = [
  { op: 'WAIT_FULL', short: '1. sem_wait(full)', desc: 'Wait for an available item' },
  { op: 'LOCK_MUTEX', short: '2. mutex_lock()', desc: 'Acquire exclusive buffer lock' },
  { op: 'REMOVE_BUFFER', short: '3. Remove Slot', desc: 'Read buffer[out] & wrap out' },
  { op: 'UNLOCK_MUTEX', short: '4. mutex_unlock()', desc: 'Leave critical section' },
  { op: 'POST_EMPTY', short: '5. sem_post(empty)', desc: 'Release empty slot to Producer' },
  { op: 'CONSUME_ITEM', short: '6. Consume Item', desc: 'Process item outside CS' }
];

function normalizeOp(op) {
  if (!op) return '';
  return op.startsWith('NEXT: ') ? op.slice(6) : op;
}

export function GuidedExecutionPanel({ simState, onAction }) {
  const stepMode = Boolean(simState?.step_mode);
  const prodOp = normalizeOp(simState?.producer?.current_op);
  const consOp = normalizeOp(simState?.consumer?.current_op);
  const prodWaiting = simState?.producer?.current_op?.startsWith('NEXT: ');
  const consWaiting = simState?.consumer?.current_op?.startsWith('NEXT: ');

  return (
    <section className="panel guided-panel">
      <div className="panel-header">
        <div className="panel-title">
          <Footprints size={18} className="text-amber" />
          <h2>Guided Execution (Real C Synchronization Gates)</h2>
        </div>

        <div className="guided-actions">
          <button
            className={`btn btn-sm ${stepMode ? 'btn-amber' : 'btn-secondary'}`}
            onClick={() => onAction('setStepMode', !stepMode)}
          >
            {stepMode ? 'Guided Step Mode: ON' : 'Enable Guided Mode'}
          </button>
          <button
            className="btn btn-sm btn-amber-solid"
            onClick={() => onAction('step', 'auto')}
          >
            <StepForward size={14} /> Execute Next Step
          </button>
          <button
            className="btn btn-sm btn-outline-producer"
            onClick={() => onAction('step', 'producer')}
          >
            <Play size={12} /> Step Producer
          </button>
          <button
            className="btn btn-sm btn-outline-consumer"
            onClick={() => onAction('step', 'consumer')}
          >
            <Play size={12} /> Step Consumer
          </button>
        </div>
      </div>

      <p className="guided-subtitle">
        Each step pauses the real C threads at <code>pthread_cond_wait(&amp;step_cond)</code> right before executing the
        actual POSIX call. Click <strong>Step Producer</strong> or <strong>Step Consumer</strong> to walk through one
        operation at a time.
      </p>

      <div className="guided-tracks">
        <div className="guided-track">
          <div className="guided-track-head text-producer">
            <span>Producer Pipeline</span>
            <span className="mono">{simState?.producer?.current_op || 'IDLE'}</span>
          </div>
          <div className="guided-step-pills">
            {PRODUCER_STEPS.map((s) => {
              const active = prodOp === s.op;
              return (
                <div
                  key={s.op}
                  className={`guided-pill ${active ? (prodWaiting ? 'gp-next' : 'gp-active-prod') : ''}`}
                  title={s.desc}
                >
                  <div className="gp-title">{s.short}</div>
                  <div className="gp-desc">{s.desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="guided-track">
          <div className="guided-track-head text-consumer">
            <span>Consumer Pipeline</span>
            <span className="mono">{simState?.consumer?.current_op || 'IDLE'}</span>
          </div>
          <div className="guided-step-pills">
            {CONSUMER_STEPS.map((s) => {
              const active = consOp === s.op;
              return (
                <div
                  key={s.op}
                  className={`guided-pill ${active ? (consWaiting ? 'gp-next' : 'gp-active-cons') : ''}`}
                  title={s.desc}
                >
                  <div className="gp-title">{s.short}</div>
                  <div className="gp-desc">{s.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
