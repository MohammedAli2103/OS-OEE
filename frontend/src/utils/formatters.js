export function formatTimeMs(ms) {
  if (!ms) return '--:--:--.---';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const mmm = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${mmm}`;
}

export function getStateTone(state) {
  switch (state) {
    case 'RUNNING':
      return 'tone-green';
    case 'STEP':
    case 'WAITING':
      return 'tone-amber';
    case 'BLOCKED':
    case 'ERROR':
      return 'tone-rose';
    case 'PAUSED':
      return 'tone-indigo';
    case 'COMPLETED':
      return 'tone-cyan';
    case 'DISABLED':
    case 'STOPPED':
    case 'IDLE':
    default:
      return 'tone-slate';
  }
}

export function getCategoryTone(category) {
  switch (category) {
    case 'PRODUCER':
      return 'cat-producer';
    case 'CONSUMER':
      return 'cat-consumer';
    case 'MUTEX':
      return 'cat-mutex';
    case 'SEMAPHORE':
      return 'cat-semaphore';
    case 'BUFFER':
      return 'cat-buffer';
    case 'WAITING':
      return 'cat-waiting';
    case 'STEP':
      return 'cat-step';
    case 'ERROR':
      return 'cat-error';
    default:
      return 'cat-info';
  }
}
