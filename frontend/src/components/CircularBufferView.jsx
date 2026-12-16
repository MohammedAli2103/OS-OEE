import { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  ChevronUp,
  Database,
  Info,
  Lock,
  Unlock
} from 'lucide-react';
import { TermTooltip } from './TermTooltip';

export function CircularBufferView({ simState }) {
  const [showWhyCircular, setShowWhyCircular] = useState(false);

  const capacity = simState?.capacity ?? 5;
  const count = simState?.buffer_count ?? 0;
  const emptyCount = Math.max(0, capacity - count);
  const inIdx = simState?.in_index ?? 0;
  const outIdx = simState?.out_index ?? 0;
  const slots =
    simState?.slots ??
    Array.from({ length: capacity }, (_, i) => ({
      index: i,
      occupied: false,
      item_id: 0,
      label: ''
    }));

  const mutexLocked = Boolean(simState?.sync?.mutex_locked);
  const mutexOwner = simState?.sync?.mutex_owner ?? 'NONE';
  const lastOp = simState?.last_buffer_op ?? { action: 'NONE', slot: -1, item: '' };
  const isFull = count === capacity;
  const isEmpty = count === 0;

  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 114;

  const opBannerText =
    lastOp.action === 'INSERT'
      ? `Inserted ${lastOp.item} into Slot ${lastOp.slot} — IN pointer moved to ${inIdx}`
      : lastOp.action === 'REMOVE'
        ? `Removed ${lastOp.item} from Slot ${lastOp.slot} — OUT pointer moved to ${outIdx}`
        : 'Waiting for first buffer insertion or removal';

  return (
    <div className="panel buffer-panel">
      <div className="panel-header">
        <div className="panel-title">
          <Database size={18} className="text-amber" />
          <h2>
            <TermTooltip
              label="Shared Bounded Circular Buffer"
              tip="A fixed-capacity ring array shared by Producer and Consumer using modulo wrap-around."
            />
          </h2>
        </div>

        <div className="buffer-state-badges">
          {isFull && <span className="status-badge tone-rose pulse-badge">BUFFER FULL</span>}
          {isEmpty && <span className="status-badge tone-amber">BUFFER EMPTY</span>}
          {!isFull && !isEmpty && (
            <span className="status-badge tone-cyan">
              {count}/{capacity} OCCUPIED
            </span>
          )}
        </div>
      </div>

      {/* Compact telemetry strip */}
      <div className="buffer-mini-stats mono">
        <span>Capacity: <strong>{capacity}</strong></span>
        <span className="text-producer">Empty: <strong>{emptyCount}</strong></span>
        <span className="text-consumer">Occupied: <strong>{count}</strong></span>
        <span>IN: <strong>{inIdx}</strong></span>
        <span>OUT: <strong>{outIdx}</strong></span>
      </div>

      <div className="circular-svg-wrap">
        <svg viewBox={`0 0 ${size} ${size}`} className="circular-svg" aria-label="Circular Buffer">
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth="16"
          />

          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={isFull ? '#fb7185' : '#38bdf8'}
            strokeOpacity="0.25"
            strokeWidth="16"
            strokeDasharray={`${(count / capacity) * 2 * Math.PI * radius} ${2 * Math.PI * radius}`}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: 'stroke-dasharray 0.35s ease' }}
          />

          <circle
            cx={cx}
            cy={cy}
            r={54}
            fill={mutexLocked ? 'rgba(251, 191, 36, 0.12)' : '#0f172a'}
            stroke={mutexLocked ? '#fbbf24' : '#334155'}
            strokeWidth="2"
            style={{ transition: 'all 0.25s ease' }}
          />
          <text x={cx} y={cy - 10} textAnchor="middle" className="svg-hub-count">
            {count} / {capacity}
          </text>
          <text x={cx} y={cy + 10} textAnchor="middle" className="svg-hub-label">
            {isFull ? 'FULL' : isEmpty ? 'EMPTY' : 'SLOTS USED'}
          </text>
          <text
            x={cx}
            y={cy + 28}
            textAnchor="middle"
            className={`svg-hub-mutex ${mutexLocked ? 'locked' : 'unlocked'}`}
          >
            {mutexLocked ? `LOCKED (${mutexOwner})` : 'MUTEX FREE'}
          </text>

          {slots.map((slot) => {
            const angle = (slot.index / capacity) * 2 * Math.PI - Math.PI / 2;
            const x = cx + radius * Math.cos(angle);
            const y = cy + radius * Math.sin(angle);
            const isIn = slot.index === inIdx;
            const isOut = slot.index === outIdx;
            const justInserted = lastOp.action === 'INSERT' && lastOp.slot === slot.index;
            const justRemoved = lastOp.action === 'REMOVE' && lastOp.slot === slot.index;

            let stroke = '#334155';
            if (justInserted) stroke = '#38bdf8';
            else if (justRemoved) stroke = '#34d399';
            else if (isIn && isOut) stroke = '#fbbf24';
            else if (isIn) stroke = '#38bdf8';
            else if (isOut) stroke = '#34d399';
            else if (slot.occupied) stroke = '#60a5fa';

            return (
              <g key={slot.index} className="svg-slot-group">
                {(justInserted || justRemoved) && (
                  <circle
                    cx={x}
                    cy={y}
                    r={33}
                    fill="none"
                    stroke={justInserted ? '#38bdf8' : '#34d399'}
                    strokeOpacity="0.45"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={slot.occupied ? 27 : 24}
                  fill={
                    justInserted
                      ? '#0c4a6e'
                      : justRemoved
                        ? '#064e3b'
                        : slot.occupied
                          ? '#172554'
                          : '#0f172a'
                  }
                  stroke={stroke}
                  strokeWidth={isIn || isOut || justInserted || justRemoved ? 3 : 2}
                  style={{ transition: 'all 0.3s ease' }}
                />
                <text x={x} y={y - 5} textAnchor="middle" className="svg-slot-idx">
                  [{slot.index}]
                </text>
                <text
                  x={x}
                  y={y + 10}
                  textAnchor="middle"
                  className={slot.occupied ? 'svg-slot-item' : 'svg-slot-empty'}
                >
                  {slot.occupied ? `#${slot.item_id}` : 'EMPTY'}
                </text>

                {isIn && (
                  <g transform={`translate(${x - 16}, ${y - 39})`}>
                    <rect width="32" height="14" rx="4" fill="#0284c7" />
                    <text x="16" y="10" textAnchor="middle" className="svg-ptr-txt">
                      IN
                    </text>
                  </g>
                )}
                {isOut && (
                  <g transform={`translate(${x - 18}, ${y + 25})`}>
                    <rect width="36" height="14" rx="4" fill="#059669" />
                    <text x="18" y="10" textAnchor="middle" className="svg-ptr-txt">
                      OUT
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div
        className={`buffer-op-callout ${
          lastOp.action === 'INSERT'
            ? 'callout-insert'
            : lastOp.action === 'REMOVE'
              ? 'callout-remove'
              : ''
        }`}
      >
        <span>{opBannerText}</span>
      </div>

      <div className="pointer-legend">
        <span className="legend-item">
          <ArrowDownToLine size={14} className="text-producer" />
          <code>in = {inIdx}</code> (Producer insert)
        </span>
        <span className="legend-item">
          <ArrowUpFromLine size={14} className="text-consumer" />
          <code>out = {outIdx}</code> (Consumer remove)
        </span>
        <span className="legend-item">
          {mutexLocked ? <Lock size={14} className="text-amber" /> : <Unlock size={14} className="text-muted" />}
          {mutexLocked ? `CS Active (${mutexOwner})` : 'CS Idle'}
        </span>
      </div>

      <div className="slot-strip">
        {slots.map((slot) => {
          const isIn = slot.index === inIdx;
          const isOut = slot.index === outIdx;
          const justInserted = lastOp.action === 'INSERT' && lastOp.slot === slot.index;
          const justRemoved = lastOp.action === 'REMOVE' && lastOp.slot === slot.index;
          return (
            <div
              key={slot.index}
              className={`slot-cell ${slot.occupied ? 'slot-occupied' : 'slot-empty'} ${
                isIn ? 'slot-ptr-in' : ''
              } ${isOut ? 'slot-ptr-out' : ''} ${
                justInserted ? 'slot-just-inserted' : ''
              } ${justRemoved ? 'slot-just-removed' : ''}`}
            >
              <div className="slot-cell-top">
                <span className="mono">S{slot.index}</span>
                <div className="slot-ptrs">
                  {isIn && <span className="ptr-pill ptr-in">IN</span>}
                  {isOut && <span className="ptr-pill ptr-out">OUT</span>}
                </div>
              </div>
              <div className="slot-cell-body mono">
                {slot.occupied ? slot.label : 'empty'}
              </div>
            </div>
          );
        })}
      </div>

      <button className="expand-toggle" onClick={() => setShowWhyCircular((v) => !v)}>
        <Info size={14} />
        <span>Why is the buffer circular?</span>
        {showWhyCircular ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {showWhyCircular && (
        <div className="expand-body">
          A circular buffer wraps <code>in_index = (in_index + 1) % {capacity}</code> and{' '}
          <code>out_index = (out_index + 1) % {capacity}</code> back to slot <code>0</code> after reaching slot{' '}
          <code>{capacity - 1}</code>. This reuses freed space at the beginning of the array in constant O(1) time
          without shifting items.
        </div>
      )}
    </div>
  );
}
