import { ArrowRight, PackageCheck, PackagePlus } from 'lucide-react';

function friendlyStatus(state) {
  switch (state) {
    case 'IDLE':
      return { label: 'Ready', tone: 'badge-neutral' };
    case 'CREATED':
      return { label: 'Created', tone: 'badge-blue' };
    case 'RUNNING':
      return { label: 'Running', tone: 'badge-green' };
    case 'WAITING':
      return { label: 'Waiting (Step)', tone: 'badge-amber' };
    case 'BLOCKED':
      return { label: 'Blocked', tone: 'badge-red' };
    case 'PAUSED':
      return { label: 'Paused', tone: 'badge-amber' };
    case 'COMPLETED':
      return { label: 'Completed', tone: 'badge-blue' };
    default:
      return { label: state || 'Ready', tone: 'badge-neutral' };
  }
}

export function SimpleStage({ simState, onSpeedChange }) {
  const prod = simState?.producer ?? {};
  const cons = simState?.consumer ?? {};
  const capacity = simState?.capacity ?? 5;
  const occupied = simState?.buffer_count ?? 0;
  const empty = Math.max(0, capacity - occupied);
  const inIdx = simState?.in_index ?? 0;
  const outIdx = simState?.out_index ?? 0;
  const lastOp = simState?.last_buffer_op ?? { action: 'NONE', slot: -1, item: '' };
  const slots =
    simState?.slots ??
    Array.from({ length: capacity }, (_, i) => ({
      index: i,
      occupied: false,
      item_id: 0,
      label: ''
    }));

  const prodBadge = friendlyStatus(prod.state);
  const consBadge = friendlyStatus(cons.state);
  const prodDelay = prod.delay_ms ?? 900;
  const consDelay = cons.delay_ms ?? 1200;

  const isInserting = lastOp.action === 'INSERT';
  const isRemoving = lastOp.action === 'REMOVE';

  return (
    <section className="stage-grid" aria-label="Producer, Shared Buffer, Consumer">
      {/* 1. PRODUCER */}
      <div className="card actor-card producer-card">
        <div className="actor-head">
          <div className="actor-title">
            <span className="actor-icon producer-icon">
              <PackagePlus size={18} />
            </span>
            <h2>Producer</h2>
          </div>
          <span className={`badge ${prodBadge.tone}`}>{prodBadge.label}</span>
        </div>

        <div className="actor-stat-box">
          <span className="stat-label">Items Produced</span>
          <span className="stat-value producer-text">{simState?.total_produced ?? 0}</span>
        </div>

        <div className="speed-control">
          <div className="speed-row">
            <label htmlFor="simple-prod-speed">Production Speed</label>
            <span className="mono">{prodDelay} ms</span>
          </div>
          <input
            id="simple-prod-speed"
            type="range"
            min={100}
            max={2500}
            step={100}
            value={prodDelay}
            onChange={(e) => onSpeedChange('producer', Number(e.target.value))}
          />
          <div className="speed-labels">
            <span>Faster</span>
            <span>Slower</span>
          </div>
        </div>
      </div>

      {/* Flow Arrow: Producer -> Buffer */}
      <div className={`flow-arrow ${isInserting ? 'flow-active-blue' : ''}`} aria-hidden="true">
        <ArrowRight size={22} />
      </div>

      {/* 2. SHARED BUFFER */}
      <div className="card buffer-card">
        <div className="buffer-head">
          <h2>Shared Circular Buffer</h2>
          <div className="buffer-counts mono">
            <span>Occupied: <strong>{occupied}</strong></span>
            <span>Empty: <strong>{empty}</strong></span>
            <span>Capacity: <strong>{capacity}</strong></span>
          </div>
        </div>

        <div className="buffer-slots-grid">
          {slots.map((slot) => {
            const isIn = slot.index === inIdx;
            const isOut = slot.index === outIdx;
            const justIn = isInserting && lastOp.slot === slot.index;
            const justOut = isRemoving && lastOp.slot === slot.index;

            return (
              <div
                key={slot.index}
                className={`slot-box ${slot.occupied ? 'slot-filled' : 'slot-vacant'} ${
                  justIn ? 'anim-enter' : ''
                } ${justOut ? 'anim-leave' : ''}`}
              >
                <div className="slot-pointers-top">
                  {isIn && <span className="ptr-badge ptr-in-badge">IN</span>}
                  {isOut && <span className="ptr-badge ptr-out-badge">OUT</span>}
                </div>
                <div className="slot-item-text mono">
                  {slot.occupied ? slot.label : 'Empty'}
                </div>
                <div className="slot-index-label mono">Slot {slot.index}</div>
              </div>
            );
          })}
        </div>

        <div className="buffer-legend">
          <span>
            <span className="legend-dot dot-blue" /> <strong>IN = {inIdx}</strong> (Next insert)
          </span>
          <span>
            <span className="legend-dot dot-green" /> <strong>OUT = {outIdx}</strong> (Next remove)
          </span>
          {occupied === capacity && <span className="tag-warn">Buffer Full</span>}
          {occupied === 0 && <span className="tag-info">Buffer Empty</span>}
        </div>
      </div>

      {/* Flow Arrow: Buffer -> Consumer */}
      <div className={`flow-arrow ${isRemoving ? 'flow-active-green' : ''}`} aria-hidden="true">
        <ArrowRight size={22} />
      </div>

      {/* 3. CONSUMER */}
      <div className="card actor-card consumer-card">
        <div className="actor-head">
          <div className="actor-title">
            <span className="actor-icon consumer-icon">
              <PackageCheck size={18} />
            </span>
            <h2>Consumer</h2>
          </div>
          <span className={`badge ${consBadge.tone}`}>{consBadge.label}</span>
        </div>

        <div className="actor-stat-box">
          <span className="stat-label">Items Consumed</span>
          <span className="stat-value consumer-text">{simState?.total_consumed ?? 0}</span>
        </div>

        <div className="speed-control">
          <div className="speed-row">
            <label htmlFor="simple-cons-speed">Consumption Speed</label>
            <span className="mono">{consDelay} ms</span>
          </div>
          <input
            id="simple-cons-speed"
            type="range"
            min={100}
            max={2500}
            step={100}
            value={consDelay}
            onChange={(e) => onSpeedChange('consumer', Number(e.target.value))}
          />
          <div className="speed-labels">
            <span>Faster</span>
            <span>Slower</span>
          </div>
        </div>
      </div>
    </section>
  );
}
