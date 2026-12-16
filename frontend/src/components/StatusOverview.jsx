import {
  Activity,
  Cpu,
  Database,
  Layers,
  PackageCheck,
  PackagePlus,
  RefreshCw,
  Server
} from 'lucide-react';
import { getStateTone } from '../utils/formatters';

export function StatusOverview({ simState, engineStatus, connected, onRestartEngine }) {
  const simStatus = simState?.sim_status ?? 'OFFLINE';
  const prodState = simState?.producer?.state ?? 'IDLE';
  const consState = simState?.consumer?.state ?? 'IDLE';
  const count = simState?.buffer_count ?? 0;
  const capacity = simState?.capacity ?? 5;
  const utilization = capacity > 0 ? Math.round((count / capacity) * 100) : 0;
  const produced = simState?.total_produced ?? 0;
  const consumed = simState?.total_consumed ?? 0;
  const maxItems = simState?.max_items ?? 0;

  return (
    <header className="top-header">
      <div className="header-brand-row">
        <div className="brand-title-wrap">
          <div className="brand-icon">
            <Cpu size={22} />
          </div>
          <div>
            <h1>Producer–Consumer Synchronization Simulator</h1>
            <p className="brand-subtitle">
              Real POSIX Pthreads, Mutex Locks &amp; Semaphores Engine in C • Node.js SSE Bridge
            </p>
          </div>
        </div>

        <div className="engine-status-cluster">
          <span className={`pill-badge ${connected ? 'tone-green' : 'tone-rose'}`}>
            <span className="dot" />
            SSE {connected ? 'Connected' : 'Disconnected'}
          </span>
          <span className={`pill-badge ${engineStatus?.running ? 'tone-cyan' : 'tone-rose'}`}>
            <Server size={13} />
            C Engine {engineStatus?.running ? `PID ${engineStatus.pid}` : 'Stopped'}
          </span>
          {!engineStatus?.running && (
            <button className="btn btn-sm btn-warning" onClick={onRestartEngine}>
              <RefreshCw size={14} /> Restart Engine
            </button>
          )}
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <Activity size={14} /> Simulation Status
          </div>
          <div className="kpi-value-row">
            <span className={`status-badge ${getStateTone(simStatus)}`}>{simStatus}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <PackagePlus size={14} className="text-producer" /> Producer Status
          </div>
          <div className="kpi-value-row">
            <span className={`status-badge ${getStateTone(prodState)}`}>{prodState}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <PackageCheck size={14} className="text-consumer" /> Consumer Status
          </div>
          <div className="kpi-value-row">
            <span className={`status-badge ${getStateTone(consState)}`}>{consState}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <Database size={14} /> Buffer Utilization
          </div>
          <div className="kpi-value-mono">
            {count} / {capacity} <span className="kpi-sub">({utilization}%)</span>
          </div>
          <div className="mini-progress">
            <div
              className={`mini-progress-fill ${
                utilization === 100 ? 'fill-full' : utilization === 0 ? 'fill-empty' : 'fill-normal'
              }`}
              style={{ width: `${utilization}%` }}
            />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <PackagePlus size={14} /> Total Produced
          </div>
          <div className="kpi-value-mono text-producer">
            {produced}
            <span className="kpi-sub">{maxItems > 0 ? ` / ${maxItems}` : ' (∞)'}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <PackageCheck size={14} /> Total Consumed
          </div>
          <div className="kpi-value-mono text-consumer">{consumed}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <Layers size={14} /> Buffer Capacity
          </div>
          <div className="kpi-value-mono">{capacity} slots</div>
        </div>
      </div>
    </header>
  );
}
