import { useEffect, useState } from 'react';
import {
  Footprints,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  StepForward
} from 'lucide-react';

export function ControlBar({ simState, onAction }) {
  const simStatus = simState?.sim_status ?? 'IDLE';
  const stepMode = Boolean(simState?.step_mode);
  const bufferCount = simState?.buffer_count ?? 0;

  const [capacityInput, setCapacityInput] = useState(simState?.capacity ?? 5);
  const [maxItemsInput, setMaxItemsInput] = useState(simState?.max_items ?? 12);
  const [csDelayInput, setCsDelayInput] = useState(simState?.cs_delay_ms ?? 120);

  useEffect(() => {
    if (simState?.capacity !== undefined) setCapacityInput(simState.capacity);
    if (simState?.max_items !== undefined) setMaxItemsInput(simState.max_items);
    if (simState?.cs_delay_ms !== undefined) setCsDelayInput(simState.cs_delay_ms);
  }, [simState?.capacity, simState?.max_items, simState?.cs_delay_ms]);

  const canResizeBuffer =
    (simStatus === 'IDLE' || simStatus === 'STOPPED' || simStatus === 'COMPLETED') &&
    bufferCount === 0;

  const isRunning = simStatus === 'RUNNING' || simStatus === 'STEP';
  const isPaused = simStatus === 'PAUSED';

  const applyConfig = () => {
    const payload = {
      max_items: Number(maxItemsInput),
      cs_delay_ms: Number(csDelayInput)
    };
    if (canResizeBuffer) {
      payload.capacity = Number(capacityInput);
    }
    onAction('setConfig', payload);
  };

  return (
    <section className="panel control-bar">
      <div className="control-group">
        <button
          className="btn btn-primary"
          onClick={() => onAction('start')}
          disabled={isRunning}
          title="Start Producer and Consumer POSIX threads"
        >
          <Play size={15} /> Start Simulation
        </button>

        <button
          className="btn btn-secondary"
          onClick={() => onAction('pause')}
          disabled={!isRunning}
          title="Pause both worker threads"
        >
          <Pause size={15} /> Pause
        </button>

        <button
          className="btn btn-secondary"
          onClick={() => onAction('resume')}
          disabled={!isPaused}
          title="Resume paused worker threads"
        >
          <SkipForward size={15} /> Resume
        </button>

        <button
          className="btn btn-danger-outline"
          onClick={() => onAction('reset')}
          title="Join threads, clear buffer, and reinitialize semaphores"
        >
          <RotateCcw size={15} /> Reset
        </button>
      </div>

      <div className="divider-v" />

      <div className="control-group">
        <button
          className={`btn ${stepMode ? 'btn-amber' : 'btn-secondary'}`}
          onClick={() => onAction('setStepMode', !stepMode)}
          title="Toggle Step-by-Step synchronization gate mode"
        >
          <Footprints size={15} /> Step Mode: {stepMode ? 'ON' : 'OFF'}
        </button>

        <button
          className="btn btn-amber-solid"
          onClick={() => onAction('step', 'auto')}
          title="Execute one controlled synchronization step"
        >
          <StepForward size={15} /> Step Forward
        </button>

        <button
          className="btn btn-sm btn-outline-producer"
          onClick={() => onAction('step', 'producer')}
          title="Step Producer thread specifically"
        >
          +1 Producer
        </button>

        <button
          className="btn btn-sm btn-outline-consumer"
          onClick={() => onAction('step', 'consumer')}
          title="Step Consumer thread specifically"
        >
          +1 Consumer
        </button>
      </div>

      <div className="divider-v" />

      <div className="config-group">
        <div className="config-field" title={canResizeBuffer ? 'Set circular buffer capacity (3-10)' : 'Reset simulation (empty buffer) to resize capacity'}>
          <label htmlFor="cfg-capacity">
            Capacity (3–10)
          </label>
          <input
            id="cfg-capacity"
            type="number"
            min={3}
            max={10}
            value={capacityInput}
            disabled={!canResizeBuffer}
            onChange={(e) => setCapacityInput(e.target.value)}
          />
        </div>

        <div className="config-field" title="0 = Unlimited production">
          <label htmlFor="cfg-max-items">Max Items (0=∞)</label>
          <input
            id="cfg-max-items"
            type="number"
            min={0}
            max={500}
            value={maxItemsInput}
            onChange={(e) => setMaxItemsInput(e.target.value)}
          />
        </div>

        <div className="config-field" title="Critical section hold delay (ms) for visual observation">
          <label htmlFor="cfg-cs-delay">CS Hold (ms)</label>
          <input
            id="cfg-cs-delay"
            type="number"
            min={0}
            max={2000}
            step={20}
            value={csDelayInput}
            onChange={(e) => setCsDelayInput(e.target.value)}
          />
        </div>

        <button className="btn btn-sm btn-primary" onClick={applyConfig}>
          <Settings2 size={14} /> Apply
        </button>
      </div>
    </section>
  );
}
