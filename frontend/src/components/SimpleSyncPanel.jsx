import { Lock, Unlock } from 'lucide-react';

export function SimpleSyncPanel({ simState }) {
  const capacity = simState?.capacity ?? 5;
  const count = simState?.buffer_count ?? 0;
  const sync = simState?.sync ?? {};
  const mutexLocked = Boolean(sync.mutex_locked);
  const mutexOwner = sync.mutex_owner ?? 'NONE';
  const emptySem = sync.empty_sem_logical ?? capacity - count;
  const fullSem = sync.full_sem_logical ?? count;

  return (
    <section className="sync-three-grid" aria-label="Synchronization Primitives">
      {/* 1. Mutex */}
      <div className={`card sync-item ${mutexLocked ? 'sync-item-locked' : ''}`}>
        <div className="sync-item-top">
          <span className="sync-item-label">Mutex</span>
          <span className={`badge ${mutexLocked ? 'badge-amber' : 'badge-neutral'}`}>
            {mutexLocked ? <Lock size={12} /> : <Unlock size={12} />}
            {mutexLocked ? `Locked (${mutexOwner})` : 'Unlocked'}
          </span>
        </div>
        <p className="sync-item-desc">
          Allows only one thread to touch the buffer at a time.
        </p>
      </div>

      {/* 2. Empty Semaphore */}
      <div className="card sync-item">
        <div className="sync-item-top">
          <span className="sync-item-label">Empty Semaphore</span>
          <span className="sync-item-val producer-text mono">{emptySem} slots</span>
        </div>
        <p className="sync-item-desc">
          Available empty slots. Producer waits when this reaches 0.
        </p>
      </div>

      {/* 3. Full Semaphore */}
      <div className="card sync-item">
        <div className="sync-item-top">
          <span className="sync-item-label">Full Semaphore</span>
          <span className="sync-item-val consumer-text mono">{fullSem} items</span>
        </div>
        <p className="sync-item-desc">
          Available items to consume. Consumer waits when this reaches 0.
        </p>
      </div>
    </section>
  );
}
