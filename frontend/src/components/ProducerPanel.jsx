import {
  AlertTriangle,
  PackagePlus,
  Pause,
  Play,
  Power,
  SkipForward
} from 'lucide-react';
import { getStateTone } from '../utils/formatters';
import { TermTooltip } from './TermTooltip';

export function ProducerPanel({ simState, onControl, onSpeedChange }) {
  const prod = simState?.producer ?? {};
  const state = prod.state ?? 'IDLE';
  const enabled = prod.enabled ?? true;
  const paused = prod.paused ?? false;
  const delayMs = prod.delay_ms ?? 900;
  const currentOp = prod.current_op ?? 'IDLE';
  const waitReason = prod.wait_reason ?? '';
  const totalProduced = simState?.total_produced ?? 0;
  const maxItems = simState?.max_items ?? 0;

  return (
    <div className="panel actor-panel producer-panel">
      <div className="panel-header">
        <div className="panel-title">
          <PackagePlus size={18} className="text-producer" />
          <h2>
            <TermTooltip
              label="Producer Thread"
              tip="POSIX thread (producer_worker) that creates items, waits on empty_sem, locks buffer_mutex, inserts, and signals full_sem."
            />
          </h2>
        </div>
        <span className={`status-badge ${getStateTone(state)}`}>{state}</span>
      </div>

      <div className="actor-metrics">
        <div className="metric-box">
          <span className="metric-label">Produced Count</span>
          <span className="metric-val text-producer">
            {totalProduced}
            {maxItems > 0 ? ` / ${maxItems}` : ''}
          </span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Last Item</span>
          <span className="metric-val mono">
            {prod.last_item_id > 0 ? `ITEM-${String(prod.last_item_id).padStart(3, '0')}` : '—'}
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
          <label htmlFor="producer-speed">Production Delay</label>
          <span className="mono">{delayMs} ms</span>
        </div>
        <input
          id="producer-speed"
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
        <button className="btn btn-sm btn-outline-producer" onClick={() => onControl('start')}>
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
