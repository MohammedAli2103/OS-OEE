import {
  AlertCircle,
  Footprints,
  Gauge,
  Info,
  Lock,
  ShieldCheck,
  Unlock
} from 'lucide-react';
import { getStateTone } from '../utils/formatters';

export function SyncMonitor({ simState, latestStepEvent }) {
  const sync = simState?.sync ?? {};
  const prod = simState?.producer ?? {};
  const cons = simState?.consumer ?? {};
  const capacity = simState?.capacity ?? 5;

  const emptyLogical = sync.empty_sem_logical ?? capacity;
  const fullLogical = sync.full_sem_logical ?? 0;
  const emptyOs = sync.empty_sem_os ?? emptyLogical;
  const fullOs = sync.full_sem_os ?? fullLogical;
  const mutexLocked = Boolean(sync.mutex_locked);
  const mutexOwner = sync.mutex_owner ?? 'NONE';
  const csActive = Boolean(sync.critical_section_active);
  const csDetail = sync.critical_section_detail || 'No thread currently in critical section';
  const lastSemOp = sync.last_sem_op || '—';

  return (
    <section className="panel sync-monitor">
      <div className="panel-header">
        <div className="panel-title">
          <ShieldCheck size={18} className="text-violet" />
          <h2>Synchronization Monitor (Live C Primitives)</h2>
        </div>
        <span className="mono text-muted last-sem-op">Last Sem Op: {lastSemOp}</span>
      </div>

      <div className="sync-grid">
        {/* Empty Semaphore */}
        <div className="sync-card">
          <div className="sync-card-head">
            <span className="sync-label">empty_sem (Available Slots)</span>
            <Gauge size={15} className="text-producer" />
          </div>
          <div className="sync-val-row">
            <span className="sync-big-num text-producer">{emptyLogical}</span>
            <span className="sync-os-diag mono" title="Raw OS sem_getvalue(&empty_sem)">
              OS sem_getvalue: {emptyOs}
            </span>
          </div>
          <div className="sem-dots">
            {Array.from({ length: capacity }, (_, i) => (
              <span key={i} className={`sem-dot ${i < emptyLogical ? 'dot-empty-sem' : ''}`} />
            ))}
          </div>
        </div>

        {/* Full Semaphore */}
        <div className="sync-card">
          <div className="sync-card-head">
            <span className="sync-label">full_sem (Filled Slots)</span>
            <Gauge size={15} className="text-consumer" />
          </div>
          <div className="sync-val-row">
            <span className="sync-big-num text-consumer">{fullLogical}</span>
            <span className="sync-os-diag mono" title="Raw OS sem_getvalue(&full_sem)">
              OS sem_getvalue: {fullOs}
            </span>
          </div>
          <div className="sem-dots">
            {Array.from({ length: capacity }, (_, i) => (
              <span key={i} className={`sem-dot ${i < fullLogical ? 'dot-full-sem' : ''}`} />
            ))}
          </div>
        </div>

        {/* Mutex Lock Status */}
        <div className={`sync-card ${mutexLocked ? 'sync-card-locked' : ''}`}>
          <div className="sync-card-head">
            <span className="sync-label">buffer_mutex Status</span>
            {mutexLocked ? (
              <Lock size={15} className="text-amber" />
            ) : (
              <Unlock size={15} className="text-muted" />
            )}
          </div>
          <div className="sync-val-row">
            <span className={`status-badge ${mutexLocked ? 'tone-amber' : 'tone-slate'}`}>
              {mutexLocked ? `LOCKED (${mutexOwner})` : 'UNLOCKED'}
            </span>
          </div>
          <p className="sync-cs-detail">{csActive ? csDetail : 'Mutual exclusion guard ready'}</p>
        </div>

        {/* Thread States & Wait Reasons */}
        <div className="sync-card">
          <div className="sync-card-head">
            <span className="sync-label">Thread Coordination</span>
            <Info size={15} className="text-cyan" />
          </div>
          <div className="thread-coord-list">
            <div className="thread-coord-row">
              <span>Producer:</span>
              <span className={`status-badge ${getStateTone(prod.state ?? 'IDLE')}`}>
                {prod.state ?? 'IDLE'}
              </span>
            </div>
            {prod.wait_reason && (
              <div className="coord-reason">
                <AlertCircle size={12} /> {prod.wait_reason}
              </div>
            )}

            <div className="thread-coord-row">
              <span>Consumer:</span>
              <span className={`status-badge ${getStateTone(cons.state ?? 'IDLE')}`}>
                {cons.state ?? 'IDLE'}
              </span>
            </div>
            {cons.wait_reason && (
              <div className="coord-reason">
                <AlertCircle size={12} /> {cons.wait_reason}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="sem-note">
        <Info size={14} />
        <span>
          <strong>OS Diagnostic Note:</strong> Logical slot counters (<code>empty={emptyLogical}</code>,{' '}
          <code>full={fullLogical}</code>) are maintained atomically inside <code>buffer_mutex</code>, while{' '}
          <code>sem_getvalue()</code> reports the raw POSIX kernel/library semaphore counter (which can reflect waiting
          threads or remain 0 while blocked).
        </span>
      </div>

      {latestStepEvent?.step_explanation && (
        <div className="step-explainer">
          <Footprints size={16} className="text-amber" />
          <div>
            <strong>Latest Operation Explanation:</strong> {latestStepEvent.step_explanation}
          </div>
        </div>
      )}
    </section>
  );
}
