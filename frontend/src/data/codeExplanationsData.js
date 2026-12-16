export const CODE_TOPICS = [
  {
    id: 'pthread_create',
    title: 'pthread_create()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_create(&eng->producer_thread',
    contextBefore: 2,
    contextAfter: 6,
    osConcept: 'Multithreading / Thread Creation',
    whatItDoes:
      'Asks the Operating System to create and start two new independent execution threads: one running `producer_worker` and one running `consumer_worker`, both receiving a pointer to the shared `SyncEngine` struct.',
    whyNeeded:
      'Without `pthread_create()`, our C program would have only a single `main` thread, so the Producer and Consumer could never run concurrently.',
    withoutIt:
      'No worker threads would spawn; `START` would do nothing or block the command loop forever.',
    activeWhenOps: ['CREATED', 'STARTING']
  },
  {
    id: 'pthread_join',
    title: 'pthread_join()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_join(prod, NULL)',
    contextBefore: 3,
    contextAfter: 6,
    osConcept: 'Thread Lifecycle & Cleanup',
    whatItDoes:
      'Waits until both `producer_thread` and `consumer_thread` finish executing and return cleanly before resetting buffers or destroying locks.',
    whyNeeded:
      'Guarantees that worker threads are completely finished before `RESET` clears memory or `SHUTDOWN` destroys mutexes and semaphores.',
    withoutIt:
      'Resetting or freeing synchronization primitives while a thread is still running causes undefined behavior or crashes.',
    activeWhenOps: ['STOPPED', 'COMPLETED']
  },
  {
    id: 'pthread_mutex_init',
    title: 'pthread_mutex_init()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_mutex_init(&eng->buffer_mutex',
    contextBefore: 1,
    contextAfter: 6,
    osConcept: 'Mutex Initialization',
    whatItDoes:
      'Initializes the POSIX mutex locks (`buffer_mutex`, `ctrl_mutex`, `emit_mutex`, `race_mutex`) and condition variables before any threads use them.',
    whyNeeded:
      'An uninitialized `pthread_mutex_t` contains indeterminate state; POSIX requires `pthread_mutex_init` before calling lock or unlock.',
    withoutIt:
      'Lock calls fail or behave unpredictably because the mutex internal state is garbage.',
    activeWhenOps: ['IDLE']
  },
  {
    id: 'pthread_mutex_lock',
    title: 'pthread_mutex_lock()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_mutex_trylock(&eng->buffer_mutex)',
    contextBefore: 1,
    contextAfter: 16,
    osConcept: 'Mutual Exclusion / Critical Section Entry',
    whatItDoes:
      'Probes `buffer_mutex` with `pthread_mutex_trylock`; if the other thread already owns the lock, reports `BLOCKED` to the UI and calls `pthread_mutex_lock` to wait until the lock is free.',
    whyNeeded:
      'Ensures Producer and Consumer never enter the Critical Section at the exact same instant.',
    withoutIt:
      'Both threads could modify `buffer[]`, `in_index`, `out_index`, and `buffer_count` simultaneously, causing race conditions and corrupted data.',
    activeWhenOps: ['LOCK_MUTEX', 'NEXT: LOCK_MUTEX']
  },
  {
    id: 'pthread_mutex_unlock',
    title: 'pthread_mutex_unlock()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_mutex_unlock(&eng->buffer_mutex);\n\n        engine_emit_event(eng, "MUTEX", "PRODUCER"',
    contextBefore: 8,
    contextAfter: 5,
    osConcept: 'Critical Section Exit',
    whatItDoes:
      'Releases exclusive ownership of `buffer_mutex` and clears `mutex_owner` back to `"NONE"`, allowing the waiting thread to enter the Critical Section next.',
    whyNeeded:
      'Once a thread finishes reading or writing the circular buffer, it must unlock the mutex so the other thread can make progress.',
    withoutIt:
      'The first thread would keep the lock forever, starving and deadlocking the other thread.',
    activeWhenOps: ['UNLOCK_MUTEX', 'NEXT: UNLOCK_MUTEX']
  },
  {
    id: 'sem_init',
    title: 'sem_init()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'sem_init(&eng->empty_sem',
    contextBefore: 1,
    contextAfter: 4,
    osConcept: 'Semaphore Initialization',
    whatItDoes:
      'Initializes `empty_sem` to `eng->capacity` (all slots start empty) and `full_sem` to `0` (zero items exist initially).',
    whyNeeded:
      'Sets the initial resource counts so Producer can run up to `capacity` times while Consumer waits immediately if the buffer starts empty.',
    withoutIt:
      'Semaphores would hold undefined values, allowing Consumer to read empty slots or blocking Producer when space is free.',
    activeWhenOps: ['IDLE']
  },
  {
    id: 'sem_wait',
    title: 'sem_wait()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'sem_trywait(&eng->empty_sem)',
    contextBefore: 1,
    contextAfter: 18,
    osConcept: 'Blocking Wait / Overflow & Underflow Prevention',
    whatItDoes:
      'Decrements `empty_sem` (Producer) or `full_sem` (Consumer). Uses `sem_trywait` first so if the value is `0`, the engine emits a `BLOCKED` event explaining why before suspending on `sem_wait()`.',
    whyNeeded:
      'Prevents Producer from inserting into a full buffer (`empty_sem == 0`) and Consumer from removing from an empty buffer (`full_sem == 0`).',
    withoutIt:
      'Producer would overwrite unconsumed slots (buffer overflow) and Consumer would read empty slots (buffer underflow).',
    activeWhenOps: ['WAIT_EMPTY', 'WAIT_FULL', 'NEXT: WAIT_EMPTY', 'NEXT: WAIT_FULL']
  },
  {
    id: 'sem_post',
    title: 'sem_post()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'sem_post(&eng->full_sem);\n        pthread_mutex_lock(&eng->ctrl_mutex);\n        snprintf(eng->last_sem_op',
    contextBefore: 2,
    contextAfter: 6,
    osConcept: 'Semaphore Signaling / Wakeup',
    whatItDoes:
      'Atomically increments `full_sem` (by Producer after inserting) or `empty_sem` (by Consumer after removing) and wakes up a sleeping thread if one was waiting.',
    whyNeeded:
      'Notifies the partner thread that a new item is ready to consume or a new empty slot is ready to fill.',
    withoutIt:
      'A blocked Producer or Consumer waiting on `sem_wait()` would sleep forever and never wake up.',
    activeWhenOps: ['POST_FULL', 'POST_EMPTY', 'NEXT: POST_FULL', 'NEXT: POST_EMPTY']
  },
  {
    id: 'sem_destroy',
    title: 'sem_destroy()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'sem_destroy(&eng->empty_sem)',
    contextBefore: 2,
    contextAfter: 4,
    osConcept: 'Resource Deallocation',
    whatItDoes:
      'Destroys `empty_sem` and `full_sem` safely after all threads are joined during `RESET` (before re-initializing) or `engine_destroy()`.',
    whyNeeded:
      'Prevents kernel/library semaphore handle leaks when resetting buffer capacity or exiting.',
    withoutIt:
      'Repeated resets or shutdowns would leak OS synchronization resources.',
    activeWhenOps: []
  },
  {
    id: 'pthread_mutex_destroy',
    title: 'pthread_mutex_destroy()',
    category: 'POSIX Functions',
    file: 'synchronization.c',
    searchPattern: 'pthread_mutex_destroy(&eng->race_mutex)',
    contextBefore: 3,
    contextAfter: 4,
    osConcept: 'Mutex Cleanup on Shutdown',
    whatItDoes:
      'Frees all condition variables and mutexes (`race_mutex`, `emit_mutex`, `ctrl_mutex`, `buffer_mutex`) after worker threads have exited.',
    whyNeeded:
      'Cleanly releases OS synchronization primitives before the `sync_engine` process terminates.',
    withoutIt:
      'Leaves allocated lock structures unfreed at program teardown.',
    activeWhenOps: []
  },
  {
    id: 'shared_buffer',
    title: 'Shared Bounded Buffer Struct',
    category: 'Architecture & Buffer',
    file: 'synchronization.h',
    searchPattern: 'typedef struct {\n    int occupied;',
    contextBefore: 0,
    contextAfter: 16,
    osConcept: 'Shared Memory Bounded Buffer',
    whatItDoes:
      'Defines each `BufferSlot` (`occupied`, `item_id`, `label`, `produced_at_ms`) and the fixed-capacity array `buffer[MAX_CAPACITY]` shared by both threads.',
    whyNeeded:
      'Gives Producer and Consumer a structured shared memory queue with identifiable items.',
    withoutIt:
      'There would be no shared storage to pass items from Producer to Consumer.',
    activeWhenOps: ['INSERT_BUFFER', 'REMOVE_BUFFER']
  },
  {
    id: 'in_out_pointers',
    title: 'IN and OUT Pointers',
    category: 'Architecture & Buffer',
    file: 'synchronization.c',
    searchPattern: 'int slot = eng->in_index;',
    contextBefore: 1,
    contextAfter: 8,
    osConcept: 'Circular Queue Indexing',
    whatItDoes:
      'Maintains `in_index` for the Producer insertion slot and `out_index` for the Consumer removal slot, preserving strict FIFO ordering.',
    whyNeeded:
      'Tracks exact read and write positions independently without scanning or shifting the array.',
    withoutIt:
      'Producer and Consumer would not know which slot to write next or read next.',
    activeWhenOps: ['INSERT_BUFFER', 'REMOVE_BUFFER', 'NEXT: INSERT_BUFFER', 'NEXT: REMOVE_BUFFER']
  },
  {
    id: 'circular_logic',
    title: 'Circular Buffer Wrap-Around',
    category: 'Architecture & Buffer',
    file: 'synchronization.c',
    searchPattern: 'eng->out_index = (eng->out_index + 1) % eng->capacity;',
    contextBefore: 4,
    contextAfter: 4,
    osConcept: 'Modulo Arithmetic Ring Buffer',
    whatItDoes:
      'Uses `% eng->capacity` so when an index reaches `capacity - 1`, adding 1 wraps seamlessly back to `0` in constant $O(1)$ time.',
    whyNeeded:
      'Reuses freed slots at the start of the array without copying or shifting remaining elements.',
    withoutIt:
      'The index would run past the end of the array (`out-of-bounds` crash) after `capacity` insertions.',
    activeWhenOps: ['INSERT_BUFFER', 'REMOVE_BUFFER']
  },
  {
    id: 'producer_fn',
    title: 'Producer Thread Function',
    category: 'Architecture & Buffer',
    file: 'synchronization.c',
    searchPattern: 'static void *producer_worker(void *arg)',
    contextBefore: 0,
    contextAfter: 25,
    osConcept: 'Producer Execution Loop',
    whatItDoes:
      'Loops while active and below `max_items`: checks pause/disable gates, creates `ITEM-XXX`, waits on `empty_sem`, locks `buffer_mutex`, inserts, unlocks, and posts `full_sem`.',
    whyNeeded:
      'Implements the complete Producer half of the OS synchronization protocol on a real POSIX thread.',
    withoutIt:
      'No items would ever be generated or inserted into the buffer.',
    activeWhenOps: ['PRODUCE_ITEM', 'WAIT_EMPTY', 'LOCK_MUTEX', 'INSERT_BUFFER', 'UNLOCK_MUTEX', 'POST_FULL']
  },
  {
    id: 'consumer_fn',
    title: 'Consumer Thread Function',
    category: 'Architecture & Buffer',
    file: 'synchronization.c',
    searchPattern: 'static void *consumer_worker(void *arg)',
    contextBefore: 0,
    contextAfter: 25,
    osConcept: 'Consumer Execution Loop',
    whatItDoes:
      'Loops while items remain or Producer is active: waits on `full_sem`, locks `buffer_mutex`, removes item at `out_index`, unlocks, posts `empty_sem`, and processes item.',
    whyNeeded:
      'Implements the Consumer half of the protocol and exits cleanly once Producer finishes and the buffer drains.',
    withoutIt:
      'The buffer would fill up once and stay full permanently.',
    activeWhenOps: ['WAIT_FULL', 'LOCK_MUTEX', 'REMOVE_BUFFER', 'UNLOCK_MUTEX', 'POST_EMPTY', 'CONSUME_ITEM']
  },
  {
    id: 'thread_sync_gate',
    title: 'Guided Step Synchronization Gate',
    category: 'Architecture & Buffer',
    file: 'synchronization.c',
    searchPattern: 'static int step_gate(SyncEngine *eng',
    contextBefore: 2,
    contextAfter: 28,
    osConcept: 'Condition Variable Synchronization Gate',
    whatItDoes:
      'When Step Mode (Guided Execution) is active, suspends the C thread on `pthread_cond_wait(&eng->step_cond, &eng->ctrl_mutex)` before each operation until the user grants a step permit.',
    whyNeeded:
      'Lets students execute one real C synchronization operation at a time without faking steps in JavaScript.',
    withoutIt:
      'Threads would run continuously at full speed, making individual mutex and semaphore steps too fast to observe.',
    activeWhenOps: ['NEXT: PRODUCE_ITEM', 'NEXT: WAIT_EMPTY', 'NEXT: LOCK_MUTEX', 'NEXT: INSERT_BUFFER', 'NEXT: UNLOCK_MUTEX', 'NEXT: POST_FULL', 'NEXT: WAIT_FULL', 'NEXT: REMOVE_BUFFER', 'NEXT: POST_EMPTY', 'NEXT: CONSUME_ITEM']
  }
];
