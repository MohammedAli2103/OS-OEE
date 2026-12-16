export const QUIZ_QUESTIONS = [
  {
    id: 1,
    topic: 'Producer–Consumer Problem',
    level: 'Beginner',
    question: 'What is another common name for the Producer–Consumer Problem in Operating Systems?',
    options: [
      'The Bounded-Buffer Problem',
      'The Page Replacement Problem',
      'The Disk Scheduling Problem',
      'The Banker’s Deadlock Problem'
    ],
    correctIndex: 0,
    explanation:
      'Because the Producer and Consumer share a fixed-size (bounded) buffer, it is widely called the Bounded-Buffer Problem.'
  },
  {
    id: 2,
    topic: 'Producer–Consumer Problem',
    level: 'Beginner',
    question: 'When must the Producer thread wait instead of inserting a new item?',
    options: [
      'When the shared buffer is full (empty_sem == 0)',
      'When the shared buffer is empty',
      'Whenever the Consumer finishes consuming an item',
      'Every time in_index equals 0'
    ],
    correctIndex: 0,
    explanation:
      'If the buffer is already full, inserting another item would cause a buffer overflow and overwrite unconsumed data.'
  },
  {
    id: 3,
    topic: 'Producer–Consumer Problem',
    level: 'Beginner',
    question: 'When must the Consumer thread wait instead of removing an item?',
    options: [
      'When the shared buffer is empty (full_sem == 0)',
      'When the shared buffer is full',
      'When empty_sem equals capacity',
      'Only when total_produced is odd'
    ],
    correctIndex: 0,
    explanation:
      'If the buffer is empty, there are zero items to consume, so sem_wait(&full_sem) blocks the Consumer until the Producer adds an item.'
  },
  {
    id: 4,
    topic: 'Multithreading',
    level: 'Beginner',
    question: 'Which POSIX function creates and launches the Producer and Consumer threads in our C engine?',
    options: ['pthread_create()', 'fork()', 'malloc()', 'sem_post()'],
    correctIndex: 0,
    explanation:
      'pthread_create() starts a new POSIX thread inside the same process address space, running producer_worker or consumer_worker.'
  },
  {
    id: 5,
    topic: 'Multithreading',
    level: 'Intermediate',
    question: 'Why do threads within the same process communicate faster than separate processes?',
    options: [
      'They share the same virtual address space (memory), so they can directly access the shared buffer',
      'They use separate hard disk partitions',
      'They never get preempted by the OS scheduler',
      'They do not need a CPU core to execute'
    ],
    correctIndex: 0,
    explanation:
      'Threads share heap and passed struct pointers like SyncEngine, avoiding expensive inter-process copying—though this requires synchronization.'
  },
  {
    id: 6,
    topic: 'Critical Section',
    level: 'Beginner',
    question: 'What is a Critical Section in multithreaded programming?',
    options: [
      'A code block that accesses shared mutable data and must be executed by at most one thread at a time',
      'Any comment written in C header files',
      'The part of a program that prints to the console',
      'A section of code that only runs when an error occurs'
    ],
    correctIndex: 0,
    explanation:
      'In our engine, inserting into buffer[in_index] and removing from buffer[out_index] are critical sections protected by buffer_mutex.'
  },
  {
    id: 7,
    topic: 'Critical Section',
    level: 'Intermediate',
    question: 'Why does the Producer generate ITEM-001 BEFORE calling pthread_mutex_lock(&buffer_mutex)?',
    options: [
      'To keep the critical section short so the Consumer is not blocked during item creation delay',
      'Because C forbids calling snprintf() while holding a mutex',
      'Because items created inside a mutex cannot be consumed',
      'To make the buffer capacity larger'
    ],
    correctIndex: 0,
    explanation:
      'Minimizing time spent inside the critical section maximizes concurrency and reduces unnecessary thread blocking.'
  },
  {
    id: 8,
    topic: 'Race Conditions',
    level: 'Beginner',
    question: 'What causes a Race Condition when two threads run `counter++` without a mutex?',
    options: [
      'The read-modify-write steps of both threads interleave, causing one thread to overwrite the other’s update',
      'The C compiler randomly subtracts 1 from integers',
      'Semaphores delete half of the CPU registers',
      'The browser refreshes too slowly'
    ],
    correctIndex: 0,
    explanation:
      'Incrementing a shared variable in memory is not atomic (Load -> Add -> Store). Overlapping threads read the same old value and lose updates.'
  },
  {
    id: 9,
    topic: 'Race Conditions',
    level: 'Intermediate',
    question: 'In our Race Condition Lab, what happens when 4 pthreads run 50,000 increments WITHOUT a mutex?',
    options: [
      'The actual counter is less than 200,000 because updates are lost',
      'The actual counter is always 200,000',
      'The actual counter is always 400,000',
      'The C engine refuses to compile'
    ],
    correctIndex: 0,
    explanation:
      'Without pthread_mutex_lock protecting the counter, concurrent read-modify-write interleavings lose updates, making actual < expected.'
  },
  {
    id: 10,
    topic: 'Mutex',
    level: 'Beginner',
    question: 'What does "Mutex" stand for?',
    options: [
      'Mutual Exclusion',
      'Multiple Execution',
      'Memory Extension',
      'Modular Thread Exchange'
    ],
    correctIndex: 0,
    explanation:
      'Mutex stands for Mutual Exclusion—ensuring only one thread owns the lock and enters the critical section at a time.'
  },
  {
    id: 11,
    topic: 'Mutex',
    level: 'Intermediate',
    question: 'Which thread is allowed to call pthread_mutex_unlock(&buffer_mutex)?',
    options: [
      'The thread that currently owns (locked) buffer_mutex',
      'Any thread in the operating system',
      'Only the main thread',
      'Only the Consumer, even when Producer locked it'
    ],
    correctIndex: 0,
    explanation:
      'A mutex enforces strict ownership: whichever thread locked it must unlock it upon leaving the critical section.'
  },
  {
    id: 12,
    topic: 'Semaphore',
    level: 'Beginner',
    question: 'What are the two fundamental operations on a POSIX semaphore `sem_t`?',
    options: [
      'sem_wait() (decrement/wait) and sem_post() (increment/signal)',
      'sem_open() and sem_close() only',
      'sem_lock() and sem_free()',
      'sem_push() and sem_pop()'
    ],
    correctIndex: 0,
    explanation:
      'sem_wait() corresponds to Dijkstra’s P() operation (wait/decrement) and sem_post() corresponds to V() (signal/increment).'
  },
  {
    id: 13,
    topic: 'Semaphore',
    level: 'Viva-Level',
    question: 'Why does our C engine maintain logical counters (`capacity - count`, `count`) alongside `sem_getvalue()`?',
    options: [
      'Because POSIX sem_getvalue() is not an atomic mirror of buffer slots when threads are blocked waiting',
      'Because sem_getvalue() only works on strings',
      'Because sem_wait() never modifies the semaphore',
      'Because JavaScript requires two numbers for every variable'
    ],
    correctIndex: 0,
    explanation:
      'When threads are waiting on a semaphore, sem_getvalue() can return 0 (glibc) or a negative waiter count (some implementations), and calling it outside the mutex is non-atomic.'
  },
  {
    id: 14,
    topic: 'Empty and Full Semaphores',
    level: 'Beginner',
    question: 'For a buffer with capacity = 7, what should `empty_sem` and `full_sem` be initialized to?',
    options: [
      'empty_sem = 7, full_sem = 0',
      'empty_sem = 0, full_sem = 7',
      'empty_sem = 7, full_sem = 7',
      'empty_sem = 1, full_sem = 1'
    ],
    correctIndex: 0,
    explanation:
      'Initially all 7 slots are empty (empty_sem = 7) and 0 slots contain items (full_sem = 0).'
  },
  {
    id: 15,
    topic: 'Empty and Full Semaphores',
    level: 'Intermediate',
    question: 'When the Consumer removes one item from the buffer and calls `sem_post(&empty_sem)`, what happens?',
    options: [
      'empty_sem increases by 1 and wakes the Producer if it was blocked waiting on a full buffer',
      'full_sem increases by 1',
      'The buffer capacity decreases by 1',
      'Both threads immediately terminate'
    ],
    correctIndex: 0,
    explanation:
      'Removing an item frees a slot, so Consumer increments empty_sem via sem_post(&empty_sem), unblocking a waiting Producer.'
  },
  {
    id: 16,
    topic: 'Circular Buffers',
    level: 'Beginner',
    question: 'Why is a Circular Buffer preferred over shifting elements in a normal array?',
    options: [
      'Advancing in/out pointers with modulo (%) takes O(1) constant time with zero element copying',
      'Circular buffers have infinite capacity',
      'C arrays cannot store structs unless circular',
      'Modulo prevents threads from ever needing a mutex'
    ],
    correctIndex: 0,
    explanation:
      'Using `(index + 1) % capacity` wraps pointers back to slot 0 instantly without shifting items on every removal.'
  },
  {
    id: 17,
    topic: 'Circular Buffers',
    level: 'Intermediate',
    question: 'Suppose capacity = 6, out_index = 5, and the Consumer removes an item. What is the new `out_index`?',
    options: ['0', '6', '4', '1'],
    correctIndex: 0,
    explanation: '(5 + 1) % 6 = 0, wrapping the removal pointer cleanly to the first slot.'
  },
  {
    id: 18,
    topic: 'Deadlocks',
    level: 'Viva-Level',
    question: 'What happens if the Producer calls `pthread_mutex_lock(&buffer_mutex)` BEFORE `sem_wait(&empty_sem)` when the buffer is full?',
    options: [
      'Deadlock: Producer sleeps while holding buffer_mutex, preventing Consumer from ever entering to free a slot',
      'Consumer automatically unlocks Producer’s mutex',
      'The OS expands the buffer capacity by 1',
      'Producer skips inserting and retries later'
    ],
    correctIndex: 0,
    explanation:
      'This violates proper lock ordering and creates a circular wait: Producer holds the mutex waiting for Consumer, while Consumer waits for the mutex.'
  },
  {
    id: 19,
    topic: 'Deadlocks',
    level: 'Viva-Level',
    question: 'How does our C engine prevent Consumer from hanging forever in `sem_wait(&full_sem)` when Producer reaches `max_items`?',
    options: [
      'Producer sets producer_done = 1 and posts a completion wakeup sentinel to full_sem so Consumer drains remaining items and exits',
      'Consumer kills the entire operating system process',
      'Node.js waits 60 seconds and crashes the backend',
      'Producer resets buffer_count to 999'
    ],
    correctIndex: 0,
    explanation:
      'Posting a completion sentinel wakes Consumer once the buffer drains; Consumer checks `producer_done && buffer_count == 0` and exits cleanly for `pthread_join()`.'
  },
  {
    id: 20,
    topic: 'Thread Synchronization',
    level: 'Viva-Level',
    question: 'Why does our C engine call `pthread_join()` during `RESET` and `SHUTDOWN` before `sem_destroy()`?',
    options: [
      'To ensure both worker threads have completely exited so no thread accesses destroyed semaphores or mutexes',
      'To double the speed of the Producer thread',
      'Because React requires pthread_join() for CSS animations',
      'To pause the Node.js event loop permanently'
    ],
    correctIndex: 0,
    explanation:
      'Destroying synchronization primitives while another thread is still blocked or running on them causes undefined behavior; joining threads first guarantees safe cleanup.'
  },
  {
    id: 21,
    topic: 'Thread Synchronization',
    level: 'Intermediate',
    question: 'How does Guided Execution (Step Mode) pause the simulation after each single operation?',
    options: [
      'Each C operation passes through step_gate() using pthread_cond_wait(&step_cond, &ctrl_mutex) until a step permit is granted',
      'React uses setTimeout() to fake the C operations in the browser',
      'The backend kills and restarts the C process on every click',
      'The OS pauses all programs on the computer'
    ],
    correctIndex: 0,
    explanation:
      'The C engine uses a genuine POSIX condition variable gate (`step_cond`) so every step advances real C thread execution.'
  },
  {
    id: 22,
    topic: 'Thread Synchronization',
    level: 'Beginner',
    question: 'Why must stdout in `engine/main.c` use `setvbuf(stdout, NULL, _IONBF, 0)` and `fflush(stdout)`?',
    options: [
      'So JSON state and event lines reach Node.js immediately over the pipe instead of waiting in a 4 KB buffer',
      'To change the font size in the browser',
      'To make `buffer_mutex` faster',
      'To convert C code into JavaScript automatically'
    ],
    correctIndex: 0,
    explanation:
      'Piped stdout defaults to block buffering; disabling buffering and flushing under `emit_mutex` guarantees real-time SSE streaming.'
  }
];
