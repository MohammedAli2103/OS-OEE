# Viva Questions, Presentation Script & Faculty Demo Checklist

## Part A: 15 Important Viva Questions & Answers

### 1. What is the Producer–Consumer problem in Operating Systems?
It is a classical process/thread synchronization problem (also called the **Bounded-Buffer Problem**) in which a Producer thread generates data items and places them into a fixed-size shared buffer, while a Consumer thread removes and processes items from the same buffer. Synchronization is required so the Producer does not overflow a full buffer, the Consumer does not underflow an empty buffer, and both do not corrupt shared buffer pointers concurrently.

### 2. Why did this project implement synchronization in C instead of JavaScript?
JavaScript runs on a single-threaded event loop (`Node.js` / browser main thread) and does not expose true preemptive OS thread scheduling, POSIX mutex locks, or kernel/library counting semaphores. Implementing the engine in **C with POSIX Pthreads (`pthread.h`) and Semaphores (`semaphore.h`)** executes real OS threads scheduled preemptively by the operating system.

### 3. What is the difference between a Mutex and a Semaphore?
- **Mutex (`pthread_mutex_t`)**: A binary locking mechanism with **ownership**. Only the thread that locked the mutex (`pthread_mutex_lock`) should unlock it (`pthread_mutex_unlock`). It enforces **mutual exclusion** around the critical section.
- **Semaphore (`sem_t`)**: A signaling/counting mechanism without thread ownership. One thread (Producer) can call `sem_post(&full_sem)` while another thread (Consumer) calls `sem_wait(&full_sem)`. In this simulator, `empty_sem` (initialized to `capacity`) and `full_sem` (initialized to `0`) coordinate buffer capacity and item availability.

### 4. Why are TWO semaphores (`empty_sem` and `full_sem`) and ONE mutex (`buffer_mutex`) needed?
- `empty_sem` tracks how many empty buffer slots remain (`N` down to `0`), blocking the Producer when the buffer is full.
- `full_sem` tracks how many filled slots are ready (`0` up to `N`), blocking the Consumer when the buffer is empty.
- `buffer_mutex` guarantees that even when both empty and full slots exist simultaneously, Producer and Consumer cannot enter the critical section (`buffer[]`, `in_index`, `out_index`, `buffer_count`) at the exact same instant.

### 5. What happens if we reverse the order of `sem_wait()` and `pthread_mutex_lock()`?
Reversing them causes a **Deadlock**! For example, if the Producer locks `buffer_mutex` first and then calls `sem_wait(&empty_sem)` when the buffer is full, it sleeps while still holding `buffer_mutex`. When the Consumer tries to remove an item to free a slot, it blocks forever on `pthread_mutex_lock(&buffer_mutex)` because the Producer is holding the lock. Therefore, `sem_wait()` MUST always happen *before* `pthread_mutex_lock()`.

### 6. Why should we NOT rely solely on `sem_getvalue()` to display available buffer slots?
Under POSIX, when threads are blocked waiting on a semaphore, `sem_getvalue()` may return `0` (on Linux/glibc) or a negative count representing waiting threads (on some implementations), and calling `sem_getvalue()` outside the critical section is also non-atomic relative to `buffer[in]`/`buffer[out]`. Therefore, our engine maintains atomic logical counters (`empty_sem_logical = capacity - buffer_count`, `full_sem_logical = buffer_count`) under `buffer_mutex` and displays `sem_getvalue()` separately as a raw OS diagnostic.

### 7. What is a Critical Section?
A Critical Section is the segment of code that accesses shared mutable resources (`buffer[]`, `in_index`, `out_index`, `buffer_count`, `total_produced`, `total_consumed`). Only one thread at a time may execute inside the critical section, enforced by `pthread_mutex_lock(&buffer_mutex)` and `pthread_mutex_unlock(&buffer_mutex)`.

### 8. What is a Race Condition and how does your simulator demonstrate it safely?
A race condition occurs when two or more threads access and modify shared data concurrently without synchronization, making the final outcome depend on OS thread scheduling timing. In our **Race Condition Lab**, multiple `pthread_t` workers increment a dedicated `volatile long long` counter: without `pthread_mutex_lock`, concurrent read-modify-write sequences overwrite each other (`actual < expected`, causing lost updates). Enabling `pthread_mutex_lock` restores exact mutual exclusion (`actual == expected`, 0 lost updates). We keep this separate from the main Producer–Consumer buffer to avoid corrupting buffer memory.

### 9. How does the Circular Buffer work mathematically?
It uses a fixed array of size `capacity` (`3..10`) with two wrap-around indices:
- Producer inserts at `buffer[in_index]`, then updates `in_index = (in_index + 1) % capacity`.
- Consumer removes from `buffer[out_index]`, then updates `out_index = (out_index + 1) % capacity`.
Modulo arithmetic wraps indices back to `0` when reaching `capacity - 1` in $O(1)$ time without shifting elements.

### 10. How do you prevent Producer or Consumer from deadlocking during Reset, Stop, or Max-Items completion?
- **Max-Items Completion**: When Producer finishes `max_items`, it sets `producer_done = 1` and calls `sem_post(&full_sem)` once as a wakeup sentinel. After Consumer drains any remaining items and wakes on the sentinel with `buffer_count == 0 && producer_done == 1`, Consumer exits cleanly.
- **Reset / Shutdown**: The controller sets `stop_requested = 1`, broadcasts `ctrl_cond` and `step_cond`, and posts both `empty_sem` and `full_sem` so any thread blocked in `sem_wait()` wakes up immediately, sees `stop_requested`, and exits for `pthread_join()`.

### 11. How is Step-by-Step Execution implemented without faking it in JavaScript?
Each Producer and Consumer step (`PRODUCE_ITEM`, `WAIT_EMPTY`, `LOCK_MUTEX`, `INSERT_BUFFER`, `UNLOCK_MUTEX`, `POST_FULL`, etc.) passes through a real C `step_gate()` using `pthread_cond_wait(&step_cond, &ctrl_mutex)`. Clicking **Step Forward** sends `{"cmd":"STEP"}` to the C engine, which grants one step permit and calls `pthread_cond_broadcast(&step_cond)` to advance exactly one real OS thread operation.

### 12. How does the Node.js backend communicate with the C engine without blocking the event loop?
Node.js spawns the compiled C binary (`sync_engine.exe`) using `child_process.spawn()`. Commands are written asynchronously to `child.stdin` as newline-delimited JSON, and `readline` reads `child.stdout` asynchronously line-by-line and broadcasts parsed events to the React UI over **Server-Sent Events (SSE)** (`GET /api/events`).

### 13. Why is `stdout` set to unbuffered (`setvbuf(stdout, NULL, _IONBF, 0)`) and flushed in C?
When a C program's `stdout` is connected to a pipe (not a terminal), C standard I/O defaults to block-buffering (~4 KB). Without unbuffered mode and `fflush(stdout)`, JSON events would sit in the C stdio buffer instead of reaching Node.js immediately. Setting `_IONBF` and flushing under `emit_mutex` guarantees instant real-time event streaming and prevents interleaved JSON lines from concurrent threads.

### 14. Why can Buffer Capacity only be changed when the simulation is stopped/idle and empty?
Changing `capacity` requires reinitializing `empty_sem` (`sem_init(&empty_sem, 0, new_capacity)`) and resetting circular buffer indices (`in_index = 0`, `out_index = 0`). Doing this while threads are active or items remain in the buffer would invalidate semaphore counts and corrupt modulo indexing. Both the frontend, backend (`HTTP 409`), and C engine enforce this safety rule.

### 15. What is the difference between `WAITING/BLOCKED` and `PAUSED` thread states in your simulator?
- **BLOCKED**: The OS kernel/synchronization primitive stopped the thread inside `sem_wait()` (e.g., buffer full or buffer empty) or `pthread_mutex_lock()` (mutex held by the other thread).
- **WAITING**: In Step-by-Step mode, the thread is ready to run its next instruction and waiting at `step_cond` for the user's Step Forward command.
- **PAUSED**: The user explicitly paused the thread via the UI, so it waits outside the critical section on `ctrl_cond` without holding `buffer_mutex` or semaphore tokens.

---

## Part B: Concise Presentation Script (3–4 Minutes)

1. **Introduction (30s)**:
   > "Good morning. Today we present our **Interactive Producer–Consumer Synchronization Simulator**. Unlike browser-only animations, our simulator runs a real **C POSIX multithreaded engine** using `pthread_t`, `pthread_mutex_t`, and `sem_t` semaphores, connected to a **Node.js/Express SSE backend** and a **React interactive dashboard**."
2. **Architecture Walkthrough (30s)**:
   > "When we click any button in React, Express sends a JSON command over `stdin` to the C process. The C Producer and Consumer threads execute real OS synchronization and stream state snapshots and events over `stdout` JSON back through Server-Sent Events to the browser."
3. **Live Demo — Normal & Full/Empty Blocking (60s)**:
   > "First, let's set Buffer Capacity to 5, Producer Delay faster than Consumer Delay, and click Start. We can watch items `ITEM-001`, `ITEM-002` enter the circular buffer, `in` and `out` pointers wrap around, and when the buffer hits `5/5`, the Producer transitions to **BLOCKED** on `sem_wait(&empty_sem)` until the Consumer frees a slot."
4. **Live Demo — Step-by-Step Mode (45s)**:
   > "Next, let's reset, enable **Step Mode**, and step the Producer one instruction at a time: `PRODUCE_ITEM` -> `WAIT_EMPTY` (`empty_sem` drops from 5 to 4) -> `LOCK_MUTEX` (the center hub turns amber showing `LOCKED (PRODUCER)`) -> `INSERT_BUFFER` -> `UNLOCK_MUTEX` -> `POST_FULL`."
5. **Live Demo — Race Condition Lab & Conclusion (45s)**:
   > "Finally, in the **Race Condition Lab**, we click **Run Both & Compare** to launch 4 real pthreads performing 50,000 increments each. Without a mutex, we observe tens of thousands of lost updates (`Actual < 200,000`). With `pthread_mutex_lock`, `Actual == 200,000` with 0 lost updates. Thank you!"

---

## Part C: Faculty Demonstration Checklist

- [ ] Open workspace in VS Code (`C:\Projects\OS - OEE`).
- [ ] Show `engine/synchronization.c` (`sem_wait`, `pthread_mutex_lock`, `sem_post`, `pthread_create`).
- [ ] Run `npm test` in VS Code terminal to demonstrate all automated C engine + Backend E2E tests passing.
- [ ] Launch backend + UI (`npm start`) and open `http://localhost:4000` in browser.
- [ ] Verify green `SSE Connected` and `C Engine PID ...` indicators in header.
- [ ] Run **Producer faster than Consumer** -> show Buffer Full & Producer `BLOCKED`.
- [ ] Run **Consumer faster than Producer** -> show Buffer Empty & Consumer `BLOCKED`.
- [ ] Demonstrate **Pause / Resume** and **Reset**.
- [ ] Demonstrate **Step-by-Step Mode** showing `empty_sem`, `buffer_mutex` lock/unlock, and `in`/`out` pointer movement.
- [ ] Demonstrate **Race Condition Lab** (`Run Both & Compare`) showing lost updates without mutex vs exact count with mutex.
- [ ] Show **Live Execution Timeline** and **Event Log** category filtering & Clear Log.
