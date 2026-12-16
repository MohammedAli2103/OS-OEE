import { MessageSquare } from 'lucide-react';

function buildBeginnerExplanation(simState, latestEvent) {
  const prod = simState?.producer ?? {};
  const cons = simState?.consumer ?? {};
  const sync = simState?.sync ?? {};
  const count = simState?.buffer_count ?? 0;
  const capacity = simState?.capacity ?? 5;

  if (!latestEvent || simState?.sim_status === 'IDLE') {
    return {
      headline: 'Ready to start. Click Start to run continuously, or Step to move one operation at a time.',
      what: 'The shared buffer is empty and both threads are waiting for your command.',
      why: `Empty semaphore starts at ${capacity} (all slots free) and Full semaphore starts at 0 (no items yet).`,
      concept: 'Bounded Buffer Initialization'
    };
  }

  if (sync.mutex_locked) {
    const owner = sync.mutex_owner === 'PRODUCER' ? 'Producer' : 'Consumer';
    return {
      headline: latestEvent.message.includes('slot')
        ? `${latestEvent.message}. (Mutex is locked by ${owner}.)`
        : `Mutex is locked because ${owner} is accessing the buffer.`,
      what: latestEvent.message,
      why: `${owner} acquired buffer_mutex before changing buffer slots (${count}/${capacity}) so the other thread cannot interfere.`,
      concept: latestEvent.os_concept || 'Mutex & Critical Section'
    };
  }

  // Prioritize clear blocking explanations when buffer is actually full or empty
  if (prod.state === 'BLOCKED' && count >= capacity) {
    return {
      headline: 'Buffer is full. Producer must wait.',
      what: latestEvent.message,
      why: `All ${capacity} slots are occupied (empty semaphore = 0). sem_wait(&empty_sem) puts the Producer to sleep until the Consumer removes an item.`,
      concept: 'Empty Semaphore & Blocking Wait'
    };
  }

  if (cons.state === 'BLOCKED' && count === 0) {
    return {
      headline: 'Buffer is empty. Consumer must wait.',
      what: latestEvent.message,
      why: 'There are 0 items in the buffer (full semaphore = 0). sem_wait(&full_sem) puts the Consumer to sleep until the Producer inserts an item.',
      concept: 'Full Semaphore & Blocking Wait'
    };
  }

  return {
    headline: latestEvent.message,
    what: latestEvent.message + (latestEvent.detail ? ` (${latestEvent.detail})` : ''),
    why:
      latestEvent.step_explanation ||
      'The C engine coordinated both POSIX threads safely using semaphores and a mutex.',
    concept: latestEvent.os_concept || 'Producer–Consumer Synchronization'
  };
}

export function WhatsHappeningBox({ simState, events }) {
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const isStepMode = Boolean(simState?.step_mode);
  const info = buildBeginnerExplanation(simState, latestEvent);

  return (
    <section className="card whats-happening" aria-live="polite">
      <div className="wh-header">
        <MessageSquare size={17} className="wh-icon" />
        <h2>WHAT&apos;S HAPPENING?</h2>
        {isStepMode && <span className="badge badge-amber">Guided Step Mode</span>}
      </div>

      <p className="wh-headline">{info.headline}</p>

      {(isStepMode || simState?.sim_status === 'COMPLETED' || simState?.producer?.state === 'BLOCKED' || simState?.consumer?.state === 'BLOCKED') && (
        <div className="wh-guided-details">
          <div>
            <strong>What happened:</strong> {info.what}
          </div>
          <div>
            <strong>Why it happened:</strong> {info.why}
          </div>
          <div>
            <strong>OS concept:</strong> {info.concept}
          </div>
        </div>
      )}
    </section>
  );
}
