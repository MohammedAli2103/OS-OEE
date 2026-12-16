import { Pause, Play, RotateCcw, SkipForward, StepForward } from 'lucide-react';

export function SimpleControls({ simState, onAction }) {
  const simStatus = simState?.sim_status ?? 'IDLE';
  const capacity = simState?.capacity ?? 5;
  const bufferCount = simState?.buffer_count ?? 0;

  const isRunning = simStatus === 'RUNNING';
  const isPaused = simStatus === 'PAUSED' || simStatus === 'STEP';
  const canChangeCapacity =
    (simStatus === 'IDLE' || simStatus === 'STOPPED' || simStatus === 'COMPLETED') &&
    bufferCount === 0;

  return (
    <section className="card controls-bar" aria-label="Simulation Controls">
      <div className="controls-buttons">
        <button
          className="btn btn-primary"
          onClick={() => onAction('start')}
          disabled={isRunning}
        >
          <Play size={15} /> Start
        </button>

        <button
          className="btn btn-neutral"
          onClick={() => onAction('pause')}
          disabled={simStatus !== 'RUNNING' && simStatus !== 'STEP'}
        >
          <Pause size={15} /> Pause
        </button>

        <button
          className="btn btn-neutral"
          onClick={() => onAction('resume')}
          disabled={!isPaused}
        >
          <SkipForward size={15} /> Resume
        </button>

        <button
          className="btn btn-step"
          onClick={() => onAction('step')}
          title="Execute one real C synchronization operation"
        >
          <StepForward size={15} /> Step
        </button>

        <button className="btn btn-neutral" onClick={() => onAction('reset')}>
          <RotateCcw size={15} /> Reset
        </button>
      </div>

      <div className="capacity-control">
        <label htmlFor="buffer-cap-select">Buffer Capacity:</label>
        <select
          id="buffer-cap-select"
          value={capacity}
          disabled={!canChangeCapacity}
          onChange={(e) => onAction('setCapacity', Number(e.target.value))}
          title={
            canChangeCapacity
              ? 'Change circular buffer size (3–10)'
              : 'Click Reset first to change buffer capacity'
          }
        >
          {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <option key={n} value={n}>
              {n} slots
            </option>
          ))}
        </select>
        {!canChangeCapacity && <span className="cap-hint">(Reset to change)</span>}
      </div>
    </section>
  );
}
