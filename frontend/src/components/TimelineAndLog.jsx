import { useMemo, useState } from 'react';
import { Clock, Terminal, Trash2 } from 'lucide-react';
import { formatTimeMs, getCategoryTone } from '../utils/formatters';

const CATEGORIES = ['ALL', 'PRODUCER', 'CONSUMER', 'MUTEX', 'SEMAPHORE', 'BUFFER', 'WAITING', 'STEP', 'ERROR', 'INFO'];

export function TimelineAndLog({ events, onClearLog }) {
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const filteredEvents = useMemo(() => {
    if (selectedCategory === 'ALL') return events;
    return events.filter((e) => e.category === selectedCategory);
  }, [events, selectedCategory]);

  const timelineItems = useMemo(() => {
    return [...filteredEvents].slice(-40).reverse();
  }, [filteredEvents]);

  const logItems = useMemo(() => {
    return [...filteredEvents].slice(-120).reverse();
  }, [filteredEvents]);

  return (
    <div className="bottom-dual-grid">
      {/* Execution Timeline */}
      <section className="panel timeline-panel">
        <div className="panel-header">
          <div className="panel-title">
            <Clock size={17} className="text-cyan" />
            <h2>Live Execution Timeline</h2>
          </div>
          <span className="text-muted mono">{timelineItems.length} recent</span>
        </div>

        <div className="timeline-list">
          {timelineItems.length === 0 ? (
            <div className="empty-state">No timeline events yet. Start or step the simulation.</div>
          ) : (
            timelineItems.map((ev, idx) => (
              <div key={`${ev.seq}-${idx}`} className="timeline-item">
                <span className="timeline-time mono">{formatTimeMs(ev.timestamp_ms)}</span>
                <span className={`timeline-dot ${getCategoryTone(ev.category)}`} />
                <div className="timeline-content">
                  <div className="timeline-head">
                    <span className={`cat-tag ${getCategoryTone(ev.category)}`}>{ev.category}</span>
                    <span className="timeline-msg">{ev.message}</span>
                  </div>
                  {ev.detail && <div className="timeline-detail">{ev.detail}</div>}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Real-Time Event Log */}
      <section className="panel log-panel">
        <div className="panel-header">
          <div className="panel-title">
            <Terminal size={17} className="text-amber" />
            <h2>Real-Time Event Log</h2>
          </div>
          <button className="btn btn-sm btn-secondary" onClick={onClearLog}>
            <Trash2 size={13} /> Clear Log
          </button>
        </div>

        <div className="filter-strip">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="event-log-box mono">
          {logItems.length === 0 ? (
            <div className="empty-state">Event log is empty.</div>
          ) : (
            logItems.map((ev, idx) => (
              <div key={`${ev.seq}-log-${idx}`} className="log-line">
                <span className="log-ts">{formatTimeMs(ev.timestamp_ms)}</span>
                <span className={`log-cat ${getCategoryTone(ev.category)}`}>[{ev.category}]</span>
                <span className="log-msg">{ev.message}</span>
                {ev.detail && <span className="log-det">— {ev.detail}</span>}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
