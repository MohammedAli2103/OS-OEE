import {
  AlertTriangle,
  PackageCheck,
  Pause,
  Play,
  Power,
  SkipForward
} from 'lucide-react';
import { getStateTone } from '../utils/formatters';
import { TermTooltip } from './TermTooltip';

export function ConsumerPanel({ simState, onControl, onSpeedChange }) {
  const cons = simState?.consumer ?? {};
  const state = cons.state ?? 'IDLE';
  const enabled = cons.enabled ?? true;
  const paused = cons.paused ?? false;
  const delayMs = cons.delay_ms ?? 1200;
  const currentOp = cons.current_op ?? 'IDLE';
  const waitReason = cons.wait_reason ?? '';
  const totalConsumed = simState?.total_consumed ?? 0;

  return (
    <div className="panel actor-panel consumer-panel">
      <div className="panel-header">
        <div className="panel-title">
          <PackageCheck size={18} className="text-consumer" />
          <h2>
            <TermTooltip
              label="Consumer Thread"
              tip="POSIX thread (consumer_worker) that waits on full_sem, locks buffer_mutex, removes items, and signals empty_sem."
            />
          </h2>
        </div>
        <span className={`status-badge ${getStateTone(state)}`}>{state}</span>
      </div>

      <div className="actor-metrics">
        <div className="metric-box">
          <span className="metric-label">Consumed Count</span>
          <span className="metric-val text-consumer">{totalConsumed}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Last Item</span>
          <span className="metric-val mono">
            {cons.last_item_id > 0 ? `ITEM-${String(cons.last_item_id).padStart(3, '0')}` : '—'}
          </span>
        </div>
      </div>

      <div className="op-box">
        <span className="op-label">Current Operation</span>
        <code className="op-code">{currentOp}</code>
      </div>

      {waitReason && (
        <div className={`wait-banner ${state === 'BLOCKED' ? 'wait-blocked' : 'wait-info'}`}>
          <AlertTriangle size={15} />
          <span>{waitReason}</span>
        </div>
      )}

      <div className="slider-box">
        <div className="slider-header">
          <label htmlFor="consumer-speed">Consumption Delay</label>
          <span className="mono">{delayMs} ms</span>
        </div>
        <input
          id="consumer-speed"
          type="range"
          min={50}
          max={3000}
          step={50}
          value={delayMs}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
        />
        <div className="slider-hints">
          <span>Fast (50ms)</span>
          <span>Slow (3000ms)</span>
        </div>
      </div>

      <div className="actor-actions">
        <button className="btn btn-sm btn-outline-consumer" onClick={() => onControl('start')}>
          <Play size={13} /> Start
        </button>
        <button
          className="btn btn-sm btn-secondary"
          onClick={() => onControl('pause')}
          disabled={paused || !enabled}
        >
          <Pause size={13} /> Pause
        </button>
        <button
          className="btn btn-sm btn-secondary"
          onClick={() => onControl('resume')}
          disabled={!paused}
        >
          <SkipForward size={13} /> Resume
        </button>
        <button
          className={`btn btn-sm ${enabled ? 'btn-secondary' : 'btn-danger-outline'}`}
          onClick={() => onControl(enabled ? 'disable' : 'enable')}
        >
          <Power size={13} /> {enabled ? 'Disable' : 'Enable'}
        </button>
      </div>
    </div>
  );
}
