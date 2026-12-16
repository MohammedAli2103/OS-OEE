export const GLOSSARY_TERMS = [
  {
    term: 'Producer Thread',
    category: 'Concurrency',
    simpleDefinition: 'A worker thread that creates data items and puts them into the shared buffer.',
    analogy: 'A baker placing freshly baked loaves onto a 5-slot display rack.',
    technicalDefinition: 'A POSIX execution thread (`pthread_t`) running `producer_worker()` that claims an empty slot via `sem_wait(&empty_sem)`, locks `buffer_mutex`, inserts an item at `buffer[in_index]`, and signals `sem_post(&full_sem)`.',
    projectExample: 'Creates ITEM-001, ITEM-002, ... in `engine/synchronization.c`.'
  },
  {
    term: 'Consumer Thread',
    category: 'Concurrency',
    simpleDefinition: 'A worker thread that takes items out of the shared buffer and processes them.',
    analogy: 'A cashier picking loaves off the display rack for customers.',
    technicalDefinition: 'A POSIX execution thread (`pthread_t`) running `consumer_worker()` that waits on `sem_wait(&full_sem)`, locks `buffer_mutex`, removes `buffer[out_index]`, and signals `sem_post(&empty_sem)`.',
    projectExample: 'Removes items from `buffer[out_index]` and increments `total_consumed`.'
  },
  {
    term: 'Shared Buffer',
    category: 'Memory',
    simpleDefinition: 'A shared storage area where Producer puts items and Consumer picks them up.',
    analogy: 'An office inbox tray shared between two coworkers.',
    technicalDefinition: 'A fixed-size array `BufferSlot buffer[MAX_CAPACITY]` inside the shared `SyncEngine` struct accessible by all threads in the process.',
    projectExample: 'Default 5 slots (configurable 3–10) visible in the center circular buffer panel.'
  },
  {
    term: 'Circular Buffer (Ring Buffer)',
    category: 'Data Structure',
    simpleDefinition: 'A fixed-size queue whose end wraps around back to the start like a circle.',
    analogy: 'A 5-seat carousel: after seat 4 comes seat 0 again.',
    technicalDefinition: 'A FIFO queue backed by a contiguous array using `(index + 1) % capacity` modulo wrap-around for O(1) enqueue/dequeue without shifting elements.',
    projectExample: 'Rendered as a circular ring with orbiting `IN` and `OUT` pointers.'
  },
  {
    term: 'IN and OUT Pointers',
    category: 'Data Structure',
    simpleDefinition: '`IN` marks where the next item will be added; `OUT` marks where the next item will be taken.',
    analogy: 'Bookmarks tracking the next empty shelf and the oldest item to take.',
    technicalDefinition: 'Integer indices `in_index` and `out_index` in `[0, capacity - 1]` updated atomically inside `buffer_mutex`.',
    projectExample: 'Blue `IN` badge and green `OUT` badge around the circular buffer slots.'
  },
  {
    term: 'Multithreading',
    category: 'OS Core',
    simpleDefinition: 'Running multiple independent tasks (threads) concurrently inside one program.',
    analogy: 'Two chefs cooking different parts of a meal in the same kitchen at the same time.',
    technicalDefinition: 'Concurrent execution of multiple OS-scheduled threads (`pthread_t`) sharing a single process address space and file descriptors.',
    projectExample: 'Main command thread + Producer thread + Consumer thread inside `sync_engine.exe`.'
  },
  {
    term: 'Critical Section',
    category: 'Synchronization',
    simpleDefinition: 'A small part of code where a thread touches shared data that no other thread may touch at the same time.',
    analogy: 'A single-lane bridge where only one car may cross at a time.',
    technicalDefinition: 'Code block accessing shared mutable state (`buffer[]`, `in_index`, `out_index`, `buffer_count`) guarded by mutual exclusion.',
    projectExample: 'Lines inside `pthread_mutex_lock(&buffer_mutex)` ... `pthread_mutex_unlock(&buffer_mutex)`.'
  },
  {
    term: 'Mutex Lock',
    category: 'Synchronization',
    simpleDefinition: 'A lock that lets only one thread enter the critical section at a time.',
    analogy: 'A bathroom door lock: whoever locks it holds the key until they unlock it.',
    technicalDefinition: 'A mutual-exclusion synchronization primitive (`pthread_mutex_t`) with strict thread ownership enforcing serialized access to shared resources.',
    projectExample: '`buffer_mutex` flashes amber `LOCKED (PRODUCER)` or `LOCKED (CONSUMER)` in the Sync Monitor.'
  },
  {
    term: 'Semaphore',
    category: 'Synchronization',
    simpleDefinition: 'A signaling counter that tracks how many slots or items are available and puts threads to sleep when 0.',
    analogy: 'A parking lot digital counter showing available spots.',
    technicalDefinition: 'A counting synchronization primitive (`sem_t`) supporting atomic `sem_wait()` (decrement/block if 0) and `sem_post()` (increment/wake waiter) without ownership constraints.',
    projectExample: '`empty_sem` and `full_sem` initialized via `sem_init()`.'
  },
  {
    term: 'empty_sem',
    category: 'Synchronization',
    simpleDefinition: 'Counts how many empty slots are currently free for the Producer to fill.',
    analogy: 'Number of empty trays left on the bakery counter.',
    technicalDefinition: 'Counting semaphore initialized to `capacity`; decremented by Producer before entering CS and incremented by Consumer after removing an item.',
    projectExample: 'Starts at `5`. When `0`, Producer enters `BLOCKED` state.'
  },
  {
    term: 'full_sem',
    category: 'Synchronization',
    simpleDefinition: 'Counts how many filled items are currently waiting for the Consumer to pick up.',
    analogy: 'Number of baked loaves sitting on the counter ready to be sold.',
    technicalDefinition: 'Counting semaphore initialized to `0`; incremented by Producer after inserting an item and decremented by Consumer before entering CS.',
    projectExample: 'Starts at `0`. When `0`, Consumer enters `BLOCKED` state.'
  },
  {
    term: 'Race Condition',
    category: 'Concurrency Hazard',
    simpleDefinition: 'A bug where two threads modify shared data at the same time and accidentally overwrite each other’s work.',
    analogy: 'Two clerks reading the same $100 balance, each adding $50, and both writing $150 instead of $200.',
    technicalDefinition: 'Non-deterministic flaw caused by unsynchronized concurrent read-modify-write accesses whose outcome depends on OS thread scheduling.',
    projectExample: 'Demonstrated safely in the Race Condition Lab (`Lost Updates > 0` without mutex).'
  },
  {
    term: 'Deadlock',
    category: 'Concurrency Hazard',
    simpleDefinition: 'A freeze where two threads wait on each other forever and neither can move.',
    analogy: 'Two cars facing each other in a narrow alley, each refusing to back up until the other moves.',
    technicalDefinition: 'Permanent blocking state satisfying mutual exclusion, hold-and-wait, no preemption, and circular wait.',
    projectExample: 'Prevented by calling `sem_wait()` before `pthread_mutex_lock()` and posting wakeup sentinels on shutdown.'
  },
  {
    term: 'Blocked State',
    category: 'Thread Lifecycle',
    simpleDefinition: 'The OS paused the thread because a resource it needs (empty slot, full item, or mutex) is not available yet.',
    analogy: 'Waiting at a red traffic light until it turns green.',
    technicalDefinition: 'Non-runnable thread state while suspended inside `sem_wait()` or `pthread_mutex_lock()` consuming zero busy-wait CPU.',
    projectExample: 'Red `BLOCKED` badge with exact wait reason shown under Producer/Consumer.'
  },
  {
    term: 'Condition Variable',
    category: 'Synchronization',
    simpleDefinition: 'A waiting room where threads sleep until a specific condition changes and someone wakes them up.',
    analogy: 'A restaurant buzzer that vibrates when your table is ready.',
    technicalDefinition: '`pthread_cond_t` paired with a mutex (`ctrl_mutex`) enabling `pthread_cond_wait`, `pthread_cond_timedwait`, and `pthread_cond_broadcast`.',
    projectExample: '`step_cond` powers Guided Execution; `ctrl_cond` handles pause/resume and interruptible delays.'
  },
  {
    term: 'sem_getvalue()',
    category: 'Diagnostics',
    simpleDefinition: 'A C function that asks the OS for the current number stored in a semaphore.',
    analogy: 'Glancing at a tally counter from across the room while others might be changing it.',
    technicalDefinition: 'POSIX function returning the current semaphore value; when threads are blocked waiting, it may return 0 or a negative waiter count depending on OS implementation.',
    projectExample: 'Displayed separately as `OS sem_getvalue` next to the atomic logical slot count.'
  },
  {
    term: 'Server-Sent Events (SSE)',
    category: 'Architecture',
    simpleDefinition: 'A live one-way web stream that lets the Express server push updates to React instantly.',
    analogy: 'A live sports ticker updating automatically without refreshing the page.',
    technicalDefinition: 'HTTP `text/event-stream` endpoint (`/api/events`) broadcasting C engine `STATE`, `EVENT`, and `RACE_DEMO_RESULT` messages in real time.',
    projectExample: 'Drives the green `SSE Connected` indicator in the top header.'
  },
  {
    term: 'Buffer Overflow & Underflow',
    category: 'Concurrency Hazard',
    simpleDefinition: 'Overflow is putting items into a full buffer; underflow is taking items from an empty buffer.',
    analogy: 'Pouring water into an overflowing cup, or drinking from an empty cup.',
    technicalDefinition: 'Invariant violations (`buffer_count > capacity` or `buffer_count < 0`) prevented by `empty_sem` and `full_sem`.',
    projectExample: 'Guaranteed impossible in our normal synchronized C engine.'
  }
];
