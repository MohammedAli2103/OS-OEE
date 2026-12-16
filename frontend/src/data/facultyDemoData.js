export const FACULTY_DEMO_STEPS = [
  {
    id: 1,
    title: 'Project Introduction',
    duration: '0:00 – 0:30',
    whatToClick: 'Stay on the main Simulator view and point to the top header badges (`SSE Connected`, `C Engine PID`).',
    whatToShow: 'The live C Engine PID badge, clean 3-column layout (Producer, Circular Buffer, Consumer), and Synchronization Monitor.',
    verbalScript:
      '"Good morning. This is our Interactive Producer–Consumer Synchronization Simulator. Unlike browser-only JS animations, all multithreading, mutex locks, and semaphores run inside a real compiled C program (`sync_engine.exe`) using POSIX pthreads, streamed live to React via Node.js and Server-Sent Events."',
    facultyQuestions: [
      {
        q: 'Why did you use C instead of doing everything in JavaScript?',
        a: 'JavaScript runs on a single-threaded event loop and does not expose preemptive OS threads, POSIX mutexes, or counting semaphores. Using C demonstrates real kernel-scheduled concurrency.'
      }
    ]
  },
  {
    id: 2,
    title: 'Problem Statement',
    duration: '0:30 – 1:00',
    whatToClick: 'Point to the Shared Bounded Circular Buffer (capacity 5) between Producer and Consumer.',
    whatToShow: 'Fixed-size buffer slots (`S0..S4`), `IN` pointer, and `OUT` pointer.',
    verbalScript:
      '"In the Bounded-Buffer Problem, a Producer generates items into a fixed-size 5-slot buffer while a Consumer removes them concurrently. Without synchronization, we get buffer overflow, underflow, race conditions on `in`/`out` pointers, or deadlocks."',
    facultyQuestions: [
      {
        q: 'What are the three core problems solved here?',
        a: '1) Mutual exclusion in the critical section, 2) Blocking Producer when full (no overflow), and 3) Blocking Consumer when empty (no underflow).'
      }
    ]
  },
  {
    id: 3,
    title: 'System Architecture',
    duration: '1:00 – 1:35',
    whatToClick: 'Briefly point out the header subtitle or open "Understand the Code" for 5 seconds, then return.',
    whatToShow: 'Three-tier pipeline: React UI -> Express REST/SSE -> C Engine (`stdin`/`stdout` JSON) -> OS Kernel.',
    verbalScript:
      '"Our architecture has three layers: React sends commands over HTTP POST to Express; Express forwards structured JSON commands over `stdin` to the C process; and the C engine emits unbuffered JSON state snapshots and events over `stdout` back through SSE."',
    facultyQuestions: [
      {
        q: 'How do you prevent stdout buffering delay between C and Node.js?',
        a: 'In `main.c`, we call `setvbuf(stdout, NULL, _IONBF, 0)` and `fflush(stdout)` under `emit_mutex` after every JSON line.'
      }
    ]
  },
  {
    id: 4,
    title: 'Producer Demonstration (Guided Execution)',
    duration: '1:35 – 2:25',
    whatToClick: 'Click "Reset", toggle "Guided Execution (Step Mode): ON", and click "+1 Producer" 6 times.',
    whatToShow: 'Watch Producer step through `PRODUCE_ITEM` -> `WAIT_EMPTY` -> `LOCK_MUTEX` -> `INSERT_BUFFER` -> `UNLOCK_MUTEX` -> `POST_FULL`, while reading the "Why Is This Happening?" panel.',
    verbalScript:
      '"Using Guided Execution, we pause the actual C threads at a condition-variable gate (`step_cond`) and execute one real OS step at a time. First Producer creates ITEM-001 outside the CS, calls `sem_wait(&empty_sem)` reducing `empty` from 5 to 4, locks `buffer_mutex`, inserts at slot 0, unlocks, and posts `full_sem`."',
    quickAction: { label: 'Setup Guided Producer Demo', type: 'GUIDED_RESET' },
    facultyQuestions: [
      {
        q: 'Is Step Mode faked on the frontend?',
        a: 'No—each step sends a `STEP` command to C, which releases one permit on `pthread_cond_wait(&step_cond, &ctrl_mutex)`.'
      }
    ]
  },
  {
    id: 5,
    title: 'Consumer Demonstration (Guided Execution)',
    duration: '2:25 – 3:05',
    whatToClick: 'Click "+1 Consumer" 6 times to watch `WAIT_FULL` -> `LOCK_MUTEX` -> `REMOVE_BUFFER` -> `UNLOCK_MUTEX` -> `POST_EMPTY` -> `CONSUME_ITEM`.',
    whatToShow: 'Watch `OUT` pointer advance from `0` to `1`, `full_sem` drop back to `0`, and `empty_sem` return to `5`.',
    verbalScript:
      '"Now the Consumer runs: `sem_wait(&full_sem)` claims ITEM-001, `pthread_mutex_lock` guards removal at `out=0`, `out` wraps modulo capacity, `pthread_mutex_unlock` exits the CS, and `sem_post(&empty_sem)` frees the slot."',
    facultyQuestions: [
      {
        q: 'Why is the buffer circular instead of shifting items left?',
        a: 'Modulo arithmetic `(out_index + 1) % capacity` runs in O(1) constant time without shifting array elements.'
      }
    ]
  },
  {
    id: 6,
    title: 'Buffer-Full Scenario (Producer Blocks)',
    duration: '3:05 – 3:55',
    whatToClick: 'Click "Setup Buffer-Full Demo" below (sets Producer=200ms, Consumer=1800ms, Step Mode OFF) and click "Start Simulation".',
    whatToShow: 'Watch buffer reach `5/5`, badge pulse `BUFFER FULL`, and Producer status turn red `BLOCKED` with reason `empty_sem == 0`.',
    verbalScript:
      '"When Producer is faster than Consumer, the buffer fills to 5/5. Producer calls `sem_trywait`/`sem_wait(&empty_sem)` when `empty == 0`, so the OS puts Producer into `BLOCKED` state until Consumer removes an item and calls `sem_post(&empty_sem)`."',
    quickAction: { label: 'Setup Buffer-Full Demo', type: 'BUFFER_FULL' },
    facultyQuestions: [
      {
        q: 'Does the blocked Producer waste CPU by spinning in a while loop?',
        a: 'No, `sem_wait()` puts the thread to sleep inside the OS scheduler until signaled by `sem_post()`.'
      }
    ]
  },
  {
    id: 7,
    title: 'Buffer-Empty Scenario (Consumer Blocks)',
    duration: '3:55 – 4:40',
    whatToClick: 'Click "Setup Buffer-Empty Demo" below (sets Producer=1800ms, Consumer=200ms) and click "Start Simulation".',
    whatToShow: 'Watch Consumer consume faster than Producer produces, hit `0/5`, and turn `BLOCKED` with reason `full_sem == 0`.',
    verbalScript:
      '"Now we reverse the speeds: Consumer drains the buffer faster than Producer supplies it. When `full_sem == 0`, Consumer transitions to `BLOCKED` on `sem_wait(&full_sem)`—zero underflow!"',
    quickAction: { label: 'Setup Buffer-Empty Demo', type: 'BUFFER_EMPTY' },
    facultyQuestions: [
      {
        q: 'What happens if Producer finishes `max_items` while Consumer is blocked?',
        a: 'Producer sets `producer_done = 1` and posts a wakeup sentinel to `full_sem` so Consumer wakes, sees an empty drained buffer, and exits cleanly.'
      }
    ]
  },
  {
    id: 8,
    title: 'Mutex Explanation',
    duration: '4:40 – 5:10',
    whatToClick: 'Open "Understand the Code" and select `pthread_mutex_lock()`, or point to `buffer_mutex Status` in the Synchronization Monitor.',
    whatToShow: 'Show the actual C critical section code and explain lock ownership and `sem_wait` before `mutex_lock` ordering.',
    verbalScript:
      '"The mutex `buffer_mutex` ensures mutual exclusion inside the critical section. Crucially, we ALWAYS call `sem_wait()` BEFORE `pthread_mutex_lock()`. Reversing them would cause a deadlock if a thread slept inside `sem_wait()` while holding the mutex."',
    facultyQuestions: [
      {
        q: 'What is the difference between a Mutex and a Semaphore?',
        a: 'A Mutex has thread ownership (the locker must unlock it) for mutual exclusion; a Semaphore is a signaling counter where one thread can `sem_post` to wake another waiting on `sem_wait`.'
      }
    ]
  },
  {
    id: 9,
    title: 'Semaphore Explanation',
    duration: '5:10 – 5:40',
    whatToClick: 'Point to the Semaphore Learning Panel on the Simulator view.',
    whatToShow: '`empty_sem = capacity - occupied`, `full_sem = occupied`, and the OS `sem_getvalue()` diagnostic note.',
    verbalScript:
      '"Notice our Semaphore Learning Panel tracks both the exact logical slot counts (`Empty = Capacity - Occupied`, `Full = Occupied`) inside the mutex AND the raw `sem_getvalue()` diagnostic, because POSIX `sem_getvalue()` alone cannot be trusted as an exact slot indicator while threads are blocked."',
    facultyQuestions: [
      {
        q: 'Why can `sem_getvalue()` differ from logical slot counts?',
        a: 'On Linux/glibc it returns 0 when waiters are blocked, on some BSD/winpthread setups it can reflect waiting threads, and calling it outside the mutex is non-atomic.'
      }
    ]
  },
  {
    id: 10,
    title: 'Race Condition Demonstration',
    duration: '5:40 – 6:25',
    whatToClick: 'Switch to the "Race Condition Lab" tab and click "Run Both & Compare".',
    whatToShow: 'Contrast Unsynchronized (lost updates, `Actual < Expected`) against Synchronized (`pthread_mutex_lock`, `Lost Updates = 0`).',
    verbalScript:
      '"To demonstrate why mutexes are mandatory without corrupting our main buffer, our Race Condition Lab runs 4 real pthreads incrementing a shared `volatile long long` counter 50,000 times each. Without a mutex, read-modify-write interleavings lose tens of thousands of updates; with `pthread_mutex_lock`, Actual equals Expected 200,000 with zero lost updates."',
    quickAction: { label: 'Open Race Condition Lab', type: 'OPEN_RACE_LAB' },
    facultyQuestions: [
      {
        q: 'Why did you isolate the race condition experiment from the main circular buffer?',
        a: 'Disabling locks on a circular buffer causes memory corruption and undefined crashes; isolating it on a dedicated counter safely demonstrates real OS lost updates.'
      }
    ]
  },
  {
    id: 11,
    title: 'Conclusion',
    duration: '6:25 – 6:50',
    whatToClick: 'Summarize from the main dashboard or show `npm test` passing in VS Code terminal.',
    whatToShow: 'Zero lost items, zero duplicates, zero overflow/underflow, and automated C + E2E test verification.',
    verbalScript:
      '"In conclusion, this application combines genuine POSIX C synchronization with live interactive visualizations, Guided Step Execution, live source code inspection, and automated testing—making Producer–Consumer synchronization observable, verifiable, and easy to learn. Thank you!"',
    facultyQuestions: [
      {
        q: 'How would you extend this to M Producers and N Consumers?',
        a: 'Spawn arrays of `pthread_t` producer and consumer threads sharing the exact same `empty_sem`, `full_sem`, and `buffer_mutex`—the semaphore and mutex protocol generalizes directly.'
      }
    ]
  }
];
