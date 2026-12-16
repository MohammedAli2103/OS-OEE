export const LESSONS = [
  {
    id: 1,
    title: 'Lesson 1: What is the Producer–Consumer Problem?',
    badge: 'Foundations',
    simpleExplanation:
      'The Producer–Consumer Problem (also called the Bounded-Buffer Problem) is a classic Operating Systems scenario where one worker (the Producer) creates data items and places them into a shared storage area of fixed size, while another worker (the Consumer) takes those items out and uses them. Because both run at the same time and share the same storage, they must coordinate so they never overwrite full slots, read empty slots, or collide.',
    realWorldExample:
      'Think of a bakery counter with 5 trays. A baker (Producer) bakes fresh bread and puts loaves on empty trays. A cashier (Consumer) picks up loaves for customers. If all 5 trays are full, the baker waits. If all 5 trays are empty, the cashier waits.',
    appConnection:
      'In our simulator, the Producer Thread creates ITEM-001, ITEM-002, etc. into a 5-slot Shared Circular Buffer (configurable 3–10), while the Consumer Thread removes and processes them.',
    terminology: [
      { term: 'Bounded Buffer', meaning: 'A fixed-size shared queue or array that can hold at most N items.' },
      { term: 'Overflow', meaning: 'Trying to insert an item when the buffer is already full.' },
      { term: 'Underflow', meaning: 'Trying to remove an item when the buffer is completely empty.' }
    ],
    diagram: [
      '[ Producer Thread ]  --->  [ Shared Buffer (Capacity = N) ]  --->  [ Consumer Thread ]',
      '   Creates items           Holds items temporarily (FIFO)        Removes & uses items'
    ].join('\n'),
    cCodeExample: `// Shared state in SyncEngine (engine/synchronization.h)
BufferSlot buffer[MAX_CAPACITY];
int capacity;      // e.g., 5 slots
int buffer_count;  // items currently in buffer`,
    knowledgeCheck: {
      question: 'What are the two main coordination mistakes the Producer–Consumer solution prevents?',
      options: [
        'Inserting into a full buffer (overflow) and removing from an empty buffer (underflow)',
        'Compiling C code too fast and running out of hard drive space',
        'Using HTML instead of CSS for the user interface',
        'Closing the terminal window before starting Vite'
      ],
      correctIndex: 0,
      explanation:
        'Proper synchronization prevents the Producer from overflowing a full buffer, prevents the Consumer from reading an empty buffer, and prevents race conditions when both access the buffer.'
    }
  },
  {
    id: 2,
    title: 'Lesson 2: What is a Producer Thread?',
    badge: 'Actors',
    simpleExplanation:
      'A Producer Thread is an independent execution worker whose job is to generate new items and safely place them into the shared buffer. It creates each item outside the critical section, waits if the buffer has no empty space, locks the buffer briefly to insert the item, and then signals that a new item is available.',
    realWorldExample:
      'Like a factory assembly robot that builds a phone, waits until there is an open spot on the conveyor belt, places the phone on the belt, and moves on to build the next phone.',
    appConnection:
      'The blue Producer Thread panel on the left shows its live state (IDLE, CREATED, RUNNING, WAITING, BLOCKED, PAUSED, COMPLETED), speed slider, and produced item counter.',
    terminology: [
      { term: 'producer_worker', meaning: 'The C function executed by the Producer POSIX thread.' },
      { term: 'next_item_id', meaning: 'Counter used to label items sequentially: ITEM-001, ITEM-002, ...' },
      { term: 'max_items', meaning: 'Optional stopping target (0 means unlimited production).' }
    ],
    diagram: [
      '1. Produce Item (ITEM-001)  -->  2. sem_wait(&empty_sem)  -->  3. lock(buffer_mutex)',
      '4. Insert at buffer[in]     -->  5. unlock(buffer_mutex)  -->  6. sem_post(&full_sem)'
    ].join('\n'),
    cCodeExample: `// Producer creates item outside Critical Section
int item_id = eng->next_item_id++;
snprintf(item_label, sizeof(item_label), "ITEM-%03d", item_id);
// Next: wait on empty_sem, lock mutex, insert into buffer[in_index]`,
    knowledgeCheck: {
      question: 'Where should the Producer generate the new item before acquiring the mutex?',
      options: [
        'Outside the critical section, so the mutex is held only for the brief buffer insertion',
        'Inside the mutex lock while sleeping for 3 seconds',
        'Inside the Consumer thread function',
        'After calling sem_destroy()'
      ],
      correctIndex: 0,
      explanation:
        'Generating items outside the critical section minimizes lock hold time so the Consumer is not unnecessarily blocked.'
    }
  },
  {
    id: 3,
    title: 'Lesson 3: What is a Consumer Thread?',
    badge: 'Actors',
    simpleExplanation:
      'A Consumer Thread is an independent worker whose job is to remove items from the shared buffer and process them. If the buffer has no items yet, the Consumer automatically goes to sleep (blocks) until the Producer inserts one. Once an item is removed safely under the mutex, the Consumer frees the slot and processes the item.',
    realWorldExample:
      'Like a print spooler that waits until a document arrives in the print queue, removes one document from the queue, frees that queue slot, and prints the pages.',
    appConnection:
      'The green Consumer Thread panel on the right displays its live state, consumed count, speed slider, and why it is waiting whenever the buffer is empty.',
    terminology: [
      { term: 'consumer_worker', meaning: 'The C function executed by the Consumer POSIX thread.' },
      { term: 'out_index', meaning: 'The buffer slot index from which the Consumer removes the next item.' },
      { term: 'Sentinel Wakeup', meaning: 'A final sem_post(&full_sem) when Producer finishes so Consumer never hangs forever.' }
    ],
    diagram: [
      '1. sem_wait(&full_sem)    -->  2. lock(buffer_mutex)   -->  3. Remove buffer[out]',
      '4. unlock(buffer_mutex)    -->  5. sem_post(&empty_sem) -->  6. Process/Consume item'
    ].join('\n'),
    cCodeExample: `// Consumer removes item inside Critical Section
int slot = eng->out_index;
eng->buffer[slot].occupied = 0;
eng->out_index = (eng->out_index + 1) % eng->capacity;
eng->buffer_count--;
eng->total_consumed++;`,
    knowledgeCheck: {
      question: 'What does the Consumer do when the shared buffer has 0 items?',
      options: [
        'It blocks cleanly inside sem_wait(&full_sem) until the Producer inserts an item',
        'It busy-loops at 100% CPU reading empty memory',
        'It deletes the buffer and exits with an error',
        'It creates its own fake items'
      ],
      correctIndex: 0,
      explanation:
        'sem_wait(&full_sem) puts the Consumer thread to sleep efficiently in the OS scheduler until sem_post(&full_sem) wakes it.'
    }
  },
  {
    id: 4,
    title: 'Lesson 4: What is a Shared Buffer?',
    badge: 'Memory',
    simpleExplanation:
      'A Shared Buffer is a region of memory accessible to multiple threads inside the same process. Because both Producer and Consumer threads share the same process address space, they can read and write to the same array of BufferSlot structures.',
    realWorldExample:
      'Think of a shared inbox tray sitting on an office desk between two coworkers: one places folders into the tray, and the other picks them up.',
    appConnection:
      'In our C engine, the shared buffer is an array `BufferSlot buffer[MAX_CAPACITY]` inside the `SyncEngine` struct passed to both `producer_worker` and `consumer_worker`.',
    terminology: [
      { term: 'Shared Memory', meaning: 'Memory accessible by multiple threads in the same process.' },
      { term: 'BufferSlot', meaning: 'Struct holding occupied flag, item_id, label, and timestamp.' },
      { term: 'Utilization', meaning: 'Percentage of buffer capacity currently filled (count / capacity).' }
    ],
    diagram: [
      'Slot 0: [ITEM-001] | Slot 1: [ITEM-002] | Slot 2: [EMPTY] | Slot 3: [EMPTY] | Slot 4: [EMPTY]',
      '        ^ out=0                              ^ in=2'
    ].join('\n'),
    cCodeExample: `typedef struct {
    int occupied;
    int item_id;
    char label[32];
    long long produced_at_ms;
} BufferSlot;`,
    knowledgeCheck: {
      question: 'Why can both Producer and Consumer threads access the exact same buffer array in C?',
      options: [
        'Threads within the same process share the same memory address space',
        'Because Node.js copies the array across the internet on every click',
        'Because C automatically encrypts variables between threads',
        'Because semaphores store the item strings'
      ],
      correctIndex: 0,
      explanation:
        'All POSIX threads created inside one process share global/heap/passed memory pointers, which is fast but requires synchronization.'
    }
  },
  {
    id: 5,
    title: 'Lesson 5: What is a Circular Buffer?',
    badge: 'Data Structures',
    simpleExplanation:
      'A Circular Buffer (Ring Buffer) treats a fixed-size linear array as if its end wraps right back around to its beginning. Instead of shifting all items left whenever the Consumer removes Slot 0, we simply advance `out_index` forward and wrap around using modulo arithmetic: `(index + 1) % capacity`.',
    realWorldExample:
      'Imagine a 5-seat merry-go-round or clock face: after passing position 4 (the last slot), the next step wraps back to position 0.',
    appConnection:
      'The center Shared Bounded Circular Buffer visualization renders slots 0 to capacity-1 around a circle, with blue IN and green OUT pointers orbiting clockwise.',
    terminology: [
      { term: 'Modulo (%)', meaning: 'Remainder operator: when index reaches capacity, (4 + 1) % 5 = 0.' },
      { term: 'IN Pointer', meaning: 'Next slot index where Producer will write.' },
      { term: 'OUT Pointer', meaning: 'Next slot index from which Consumer will read.' }
    ],
    diagram: [
      '       [0] EMPTY',
      '  [4]              [1] ITEM-002 (OUT)',
      '  [3] ITEM-004     [2] ITEM-003',
      '  in_index = (3 + 1) % 5 = 4 (wraps around!)'
    ].join('\n'),
    cCodeExample: `// Producer wraps insertion pointer in O(1) time
eng->in_index = (eng->in_index + 1) % eng->capacity;

// Consumer wraps removal pointer in O(1) time
eng->out_index = (eng->out_index + 1) % eng->capacity;`,
    knowledgeCheck: {
      question: 'If capacity is 5 and in_index is currently 4, what is the next in_index after insertion?',
      options: ['0', '5', '1', '-1'],
      correctIndex: 0,
      explanation: '(4 + 1) % 5 equals 0, wrapping the insertion pointer cleanly back to the start of the array.'
    }
  },
  {
    id: 6,
    title: 'Lesson 6: What is Multithreading?',
    badge: 'OS Core',
    simpleExplanation:
      'Multithreading lets a single program run multiple independent paths of execution (threads) concurrently. The Operating System scheduler switches CPU time between threads—or runs them simultaneously on different CPU cores—so Producer and Consumer work independently without waiting on a single loop.',
    realWorldExample:
      'In a restaurant kitchen, one chef chops vegetables while another grills burgers at the same time inside the same kitchen.',
    appConnection:
      'Our C program starts `main()` for stdin command handling, and spawns two POSIX worker threads (`producer_thread` and `consumer_thread`) via `pthread_create()`.',
    terminology: [
      { term: 'POSIX Thread (pthread_t)', meaning: 'Standard C thread handle managed by the OS scheduler.' },
      { term: 'Preemption', meaning: 'The OS pausing one thread mid-execution to run another thread.' },
      { term: 'Non-deterministic Order', meaning: 'The exact interleaving order of threads can vary from run to run.' }
    ],
    diagram: [
      'Process (sync_engine.exe)',
      ' ├── Main Thread      : Reads JSON commands from Node.js stdin',
      ' ├── Producer Thread  : Runs producer_worker() concurrently',
      ' └── Consumer Thread  : Runs consumer_worker() concurrently'
    ].join('\n'),
    cCodeExample: `int rc1 = pthread_create(&eng->producer_thread, NULL, producer_worker, eng);
int rc2 = pthread_create(&eng->consumer_thread, NULL, consumer_worker, eng);`,
    knowledgeCheck: {
      question: 'Why does the execution order between Producer and Consumer sometimes change between runs?',
      options: [
        'Because the OS scheduler interleaves concurrent threads unpredictably based on CPU timing',
        'Because JavaScript randomizes the logs',
        'Because C arrays shuffle themselves automatically',
        'Because mutexes pick random winners before locking'
      ],
      correctIndex: 0,
      explanation:
        'True OS multithreading schedules threads preemptively, so the exact interleaving of concurrent operations is non-deterministic.'
    }
  },
  {
    id: 7,
    title: 'Lesson 7: What is a Critical Section?',
    badge: 'Synchronization',
    simpleExplanation:
      'A Critical Section is the small block of code where a thread reads or modifies shared variables that other threads also touch. Only ONE thread may be inside the Critical Section at any moment; otherwise shared pointers and counters get corrupted.',
    realWorldExample:
      'Like a single-person ATM booth or a one-lane bridge: only one person/car enters at a time while others wait outside.',
    appConnection:
      'When Producer executes `INSERT_BUFFER` or Consumer executes `REMOVE_BUFFER`, the Synchronization Monitor lights up amber showing `LOCKED` and the exact Critical Section activity.',
    terminology: [
      { term: 'Critical Section', meaning: 'Code segment accessing shared mutable state (buffer, in, out, count).' },
      { term: 'Mutual Exclusion', meaning: 'Guaranteeing at most one thread executes in the Critical Section at a time.' }
    ],
    diagram: [
      'pthread_mutex_lock(&buffer_mutex);   <-- Enter Critical Section',
      '   // Modify buffer[in], in_index, buffer_count safely',
      'pthread_mutex_unlock(&buffer_mutex); <-- Exit Critical Section'
    ].join('\n'),
    cCodeExample: `pthread_mutex_lock(&eng->buffer_mutex);
// --- CRITICAL SECTION START ---
int slot = eng->in_index;
eng->buffer[slot].occupied = 1;
eng->in_index = (eng->in_index + 1) % eng->capacity;
eng->buffer_count++;
// --- CRITICAL SECTION END ---
pthread_mutex_unlock(&eng->buffer_mutex);`,
    knowledgeCheck: {
      question: 'Which variables belong inside the Critical Section in our simulator?',
      options: [
        'buffer[], in_index, out_index, buffer_count, total_produced, and total_consumed',
        'Only the browser CSS theme colors',
        'Only local loop variables inside one thread',
        'The compiled binary file path'
      ],
      correctIndex: 0,
      explanation:
        'Any variable read and written by multiple threads concurrently must be protected inside the critical section.'
    }
  },
  {
    id: 8,
    title: 'Lesson 8: What is a Race Condition?',
    badge: 'Concurrency Bug',
    simpleExplanation:
      'A Race Condition happens when two or more threads read and update shared data at the same time without a lock. Even a simple `count++` takes 3 CPU steps (Read, Add 1, Write). If two threads overlap during those 3 steps, one update overwrites the other and is lost forever!',
    realWorldExample:
      'Two bank clerks check an account balance of $100 at the same moment. Both add $50 and write back $150 instead of $200 — $50 vanishes!',
    appConnection:
      'Use the live Race Condition Experiment right below to run real unsynchronized pthreads vs mutex-protected pthreads on an isolated counter and watch lost updates happen live.',
    terminology: [
      { term: 'Read-Modify-Write', meaning: '3-step non-atomic update: load value -> add 1 -> store back.' },
      { term: 'Lost Update', meaning: 'An increment that disappears because another thread overwrote the same value.' }
    ],
    diagram: [
      'Thread A: reads counter (0)       Thread B: reads counter (0)',
      'Thread A: adds 1 -> (1)           Thread B: adds 1 -> (1)',
      'Thread A: writes 1                Thread B: writes 1   [Expected 2, Actual 1!]'
    ].join('\n'),
    cCodeExample: `// Unsynchronized Race Demo (engine/synchronization.c)
long long tmp = *w->counter;   // Read
if ((i & 0x1F) == 0) sched_yield();
*w->counter = tmp + 1;         // Write (can overwrite another thread!)`,
    knowledgeCheck: {
      question: 'If 4 threads each increment an unprotected shared counter 50,000 times, what usually happens?',
      options: [
        'Actual count is significantly less than 200,000 due to lost updates',
        'Actual count is guaranteed to be exactly 200,000',
        'The CPU automatically inserts a mutex',
        'The counter becomes negative'
      ],
      correctIndex: 0,
      explanation:
        'Without mutual exclusion, threads interleave between reading and writing the counter, losing tens of thousands of updates.'
    }
  },
  {
    id: 9,
    title: 'Lesson 9: What is a Mutex Lock?',
    badge: 'Synchronization',
    simpleExplanation:
      'A Mutex (Mutual Exclusion Lock) is like a key to a room. Only one thread can hold the key (`pthread_mutex_lock`) at any time. If a second thread tries to lock the mutex while it is held, the OS puts the second thread to sleep until the owner unlocks it (`pthread_mutex_unlock`).',
    realWorldExample:
      'A restroom door with an Occupied/Vacant lock: only the person inside who locked it can unlock it when leaving.',
    appConnection:
      'Our C engine uses `pthread_mutex_t buffer_mutex`. In Guided Execution (Step Mode), you can watch `buffer_mutex` switch to `LOCKED (PRODUCER)` and block Consumer if Consumer tries to lock it simultaneously.',
    terminology: [
      { term: 'Ownership', meaning: 'Only the thread that locked a mutex may unlock it.' },
      { term: 'pthread_mutex_trylock', meaning: 'Checks whether the mutex is free without immediately blocking.' }
    ],
    diagram: [
      'Producer: pthread_mutex_lock(&buffer_mutex)   --> [LOCKED by PRODUCER]',
      'Consumer: pthread_mutex_lock(&buffer_mutex)   --> [BLOCKED until Producer unlocks]',
      'Producer: pthread_mutex_unlock(&buffer_mutex) --> [UNLOCKED -> Consumer wakes up!]'
    ].join('\n'),
    cCodeExample: `if (pthread_mutex_trylock(&eng->buffer_mutex) != 0) {
    // Emit BLOCKED status so UI explains why thread is waiting
    pthread_mutex_lock(&eng->buffer_mutex);
}`,
    knowledgeCheck: {
      question: 'Which rule distinguishes a Mutex from a Counting Semaphore?',
      options: [
        'A Mutex has ownership: the thread that locks it must be the one to unlock it',
        'A Mutex can count up to 10 items automatically',
        'A Mutex does not work in C',
        'A Mutex allows 5 threads in the critical section at once'
      ],
      correctIndex: 0,
      explanation:
        'Mutexes enforce strict ownership for mutual exclusion, whereas semaphores allow one thread to signal (sem_post) another waiting thread (sem_wait).'
    }
  },
  {
    id: 10,
    title: 'Lesson 10: What is a Semaphore?',
    badge: 'Synchronization',
    simpleExplanation:
      'A Semaphore (`sem_t`) is an integer counter with two atomic operations: `sem_wait()` (wait/decrement by 1; if 0, sleep until > 0) and `sem_post()` (increment by 1 and wake up a waiting thread). Unlike a mutex, one thread can call `sem_post` to wake up a completely different thread waiting on `sem_wait`.',
    realWorldExample:
      'A parking garage display showing "5 Spaces Available". Each entering car decreases the sign (`sem_wait`), and if it hits 0, cars wait at the gate until an exiting car increases the sign (`sem_post`).',
    appConnection:
      'Our engine uses two POSIX semaphores (`empty_sem` and `full_sem`) initialized via `sem_init()` to coordinate Producer and Consumer without busy-waiting.',
    terminology: [
      { term: 'sem_wait() / P()', meaning: 'Decrements semaphore if > 0; otherwise blocks the calling thread.' },
      { term: 'sem_post() / V()', meaning: 'Increments semaphore and wakes a waiting thread if any are blocked.' }
    ],
    diagram: [
      'sem_wait(&S):  if (S > 0) S--;  else sleep until S > 0',
      'sem_post(&S):  S++;             wake up a sleeping thread'
    ].join('\n'),
    cCodeExample: `sem_init(&eng->empty_sem, 0, (unsigned int)eng->capacity);
sem_init(&eng->full_sem, 0, 0);
// ...
sem_wait(&eng->empty_sem);  // claim 1 empty slot
sem_post(&eng->full_sem);   // signal 1 filled slot`,
    knowledgeCheck: {
      question: 'What happens when a thread calls sem_wait(&sem) and the semaphore value is 0?',
      options: [
        'The thread blocks (sleeps) until another thread calls sem_post(&sem)',
        'The semaphore becomes -999 and crashes',
        'The thread skips the wait and modifies the buffer anyway',
        'The mutex automatically unlocks itself'
      ],
      correctIndex: 0,
      explanation:
        'sem_wait() suspends the calling thread in the OS scheduler when the count is 0, preventing overflow or underflow without wasting CPU.'
    }
  },
  {
    id: 11,
    title: 'Lesson 11: Empty and Full Semaphores',
    badge: 'Coordination',
    simpleExplanation:
      'Why do we need TWO semaphores? `empty_sem` starts at `Capacity` (e.g., 5) and counts empty slots—the Producer waits on it before inserting. `full_sem` starts at `0` and counts filled slots—the Consumer waits on it before removing. Together they satisfy `Empty + Full = Capacity` when no thread is mid-operation.',
    realWorldExample:
      'Imagine 5 parking spots: `Empty Spaces = 5, Occupied Spaces = 0`. When a car parks, Empty drops to 4 and Occupied rises to 1. When a car leaves, Occupied drops to 0 and Empty rises to 5.',
    appConnection:
      'The Semaphore Learning Panel displays both `empty_sem` and `full_sem` live, explains why each changes, and distinguishes logical slot counts from raw `sem_getvalue()`.',
    terminology: [
      { term: 'empty_sem', meaning: 'Starts at capacity (N). Decremented by Producer, incremented by Consumer.' },
      { term: 'full_sem', meaning: 'Starts at 0. Decremented by Consumer, incremented by Producer.' }
    ],
    diagram: [
      'Initial (Capacity=5):   empty_sem = 5  |  full_sem = 0   (Consumer blocks if it tries)',
      'After 1 Insert:         empty_sem = 4  |  full_sem = 1',
      'Buffer Full (5 items):  empty_sem = 0  |  full_sem = 5   (Producer blocks if it tries)'
    ].join('\n'),
    cCodeExample: `// Logical invariant inside buffer_mutex:
empty_logical = capacity - buffer_count;
full_logical  = buffer_count;`,
    knowledgeCheck: {
      question: 'If buffer capacity is 5 and 3 items are currently inside the buffer, what are empty_sem and full_sem?',
      options: [
        'empty_sem = 2, full_sem = 3',
        'empty_sem = 3, full_sem = 2',
        'empty_sem = 5, full_sem = 0',
        'empty_sem = 0, full_sem = 0'
      ],
      correctIndex: 0,
      explanation: '2 slots remain empty (5 - 3 = 2) and 3 slots are occupied (full = 3).'
    }
  },
  {
    id: 12,
    title: 'Lesson 12: How the Complete Synchronization Algorithm Works',
    badge: 'Mastery',
    simpleExplanation:
      'The complete algorithm combines `empty_sem`, `full_sem`, and `buffer_mutex` in strict order: always call `sem_wait()` BEFORE `pthread_mutex_lock()`. If you locked the mutex first and then blocked on `sem_wait()`, the other thread could never lock the mutex to free/fill a slot—causing a Deadlock!',
    realWorldExample:
      'Never lock the shared warehouse door before checking if a delivery truck has space to unload; check space first (`sem_wait`), then enter and lock the door (`mutex_lock`), unload, unlock (`mutex_unlock`), and notify (`sem_post`).',
    appConnection:
      'Try **Guided Execution** on the Simulator tab to step through all 6 Producer operations and 6 Consumer operations one C instruction at a time!',
    terminology: [
      { term: 'Deadlock', meaning: 'Two threads waiting on each other forever so neither can proceed.' },
      { term: 'Lock Ordering', meaning: 'Waiting on counting semaphores BEFORE acquiring buffer_mutex.' }
    ],
    diagram: [
      'PRODUCER: produce() -> sem_wait(&empty) -> mutex_lock() -> insert() -> mutex_unlock() -> sem_post(&full)',
      'CONSUMER: sem_wait(&full) -> mutex_lock() -> remove() -> mutex_unlock() -> sem_post(&empty) -> consume()'
    ].join('\n'),
    cCodeExample: `// Correct order prevents Deadlock:
sem_wait(&eng->empty_sem);          // 1. Wait for space FIRST
pthread_mutex_lock(&eng->buffer_mutex); // 2. Then lock Critical Section
// ... insert item into buffer[in_index] ...
pthread_mutex_unlock(&eng->buffer_mutex); // 3. Release lock
sem_post(&eng->full_sem);           // 4. Wake Consumer`,
    knowledgeCheck: {
      question: 'What happens if Producer calls pthread_mutex_lock(&buffer_mutex) BEFORE sem_wait(&empty_sem) when the buffer is full?',
      options: [
        'Deadlock! Producer sleeps holding the mutex, so Consumer can never lock the mutex to remove an item',
        'The simulation runs twice as fast',
        'The buffer automatically doubles its capacity',
        'Nothing changes; order does not matter'
      ],
      correctIndex: 0,
      explanation:
        'Holding buffer_mutex while sleeping on sem_wait(&empty_sem) prevents Consumer from entering the critical section to free a slot—a classic deadlock.'
    }
  }
];
