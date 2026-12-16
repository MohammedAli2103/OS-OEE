# Interactive Producer–Consumer Synchronization Simulator — Project Report

---

## 1. Title
**Interactive Producer–Consumer Synchronization Simulator Using Real POSIX Pthreads, Mutex Locks, Semaphores, Node.js SSE, and React**

---

## 2. Abstract
Concurrency and thread synchronization are foundational concepts in Operating Systems, yet students often struggle to visualize how kernel/library primitives such as mutexes, counting semaphores, and bounded circular buffers behave at runtime. Many classroom tools simulate concurrency using single-threaded JavaScript timers, which fail to demonstrate true preemptive scheduling and OS blocking. This project delivers an interactive full-stack **Producer–Consumer Synchronization Simulator** whose synchronization core is implemented in **C using POSIX Pthreads (`pthread_t`), Mutex Locks (`pthread_mutex_t`), Condition Variables (`pthread_cond_t`), and Counting Semaphores (`sem_t`)**. A **Node.js + Express** backend manages the C engine via `child_process.spawn` over structured newline-delimited JSON pipes and streams real-time state snapshots and chronological events to a **React + Vite** dark-themed dashboard via **Server-Sent Events (SSE)**. The simulator supports live speed controls, configurable circular buffer capacity (`3–10`), step-by-step execution gates, independent thread pause/resume/enable/disable, and an isolated **Race Condition Lab** that empirically contrasts unsynchronized shared-counter increments with mutex-protected execution.

---

## 3. Problem Statement
In a shared-memory concurrent system, a Producer thread generates data items into a fixed-size bounded buffer while a Consumer thread removes them. Without proper synchronization:
1. **Buffer Overflow**: The Producer writes into a full buffer, overwriting unconsumed data.
2. **Buffer Underflow**: The Consumer reads from an empty buffer, processing garbage or stale data.
3. **Race Conditions**: Simultaneous non-atomic updates to `in`, `out`, `count`, or buffer slots corrupt shared state.
4. **Deadlocks**: Improper lock ordering or missing wakeup signals cause threads to block indefinitely.

Students need an interactive, observable system backed by **actual C OS synchronization**—not synthetic animations—to inspect these phenomena step-by-step and in real time.

---

## 4. Objectives
1. Implement a genuine multithreaded Producer–Consumer engine in **C** using POSIX `pthread_create`, `pthread_mutex_t`, `pthread_cond_t`, and `sem_t` (`sem_wait`, `sem_post`, `sem_trywait`, `sem_getvalue`).
2. Enforce mutual exclusion in the critical section and prevent buffer overflow, underflow, race conditions, and deadlocks.
3. Provide safe lifecycle operations: start, pause, resume, reset, step-by-step execution, and graceful shutdown.
4. Build a non-blocking **Node.js/Express** backend bridging `stdin/stdout` JSON communication to HTTP REST and **SSE** streams.
5. Design a modern, responsive **React** dashboard displaying live circular buffer slot states, `in`/`out` pointers, semaphore counters, mutex ownership, chronological execution timeline, and real-time event logs.
6. Include an isolated **Race Condition Demonstration Lab** comparing unsynchronized vs. mutex-protected pthread increments.

---

## 5. Introduction
Modern operating systems execute multiple threads concurrently across CPU cores. While concurrency improves throughput and responsiveness, sharing memory between threads introduces subtle synchronization bugs. The **Producer–Consumer Problem** (also called the Bounded-Buffer Problem), formulated by Edsger W. Dijkstra, models the canonical relationship between data generators and data processors connected by a finite queue. Solving it cleanly requires combining **mutual exclusion** (ensuring only one thread modifies buffer metadata at a time) with **condition synchronization** (blocking the Producer when full and the Consumer when empty).

---

## 6. Theory of Producer–Consumer Problem
Given a shared circular buffer of capacity $N$:
- **`buffer[0..N-1]`**: Fixed-size array storing produced items.
- **`in`**: Index where the Producer inserts the next item (`in = (in + 1) % N`).
- **`out`**: Index where the Consumer removes the next item (`out = (out + 1) % N`).
- **`empty_sem`**: Counting semaphore initialized to $N$ (tracks empty slots).
- **`full_sem`**: Counting semaphore initialized to $0$ (tracks occupied slots).
- **`buffer_mutex`**: Binary mutex lock protecting the critical section (`buffer[]`, `in`, `out`, `buffer_count`).

**Correct Lock Ordering Rule**:
- Producer executes `sem_wait(&empty_sem)` **before** `pthread_mutex_lock(&buffer_mutex)`, then inserts, calls `pthread_mutex_unlock(&buffer_mutex)`, and finishes with `sem_post(&full_sem)`.
- Consumer executes `sem_wait(&full_sem)` **before** `pthread_mutex_lock(&buffer_mutex)`, then removes, calls `pthread_mutex_unlock(&buffer_mutex)`, and finishes with `sem_post(&empty_sem)`.
Reversing `sem_wait` and `pthread_mutex_lock` would create a circular wait deadlock when the buffer is full or empty.

---

## 7. System Architecture

```text
React Frontend (Vite + Lucide Icons)
        │  HTTP POST (commands)  ▲  SSE /api/events (live state & logs)
        ▼                        │
Node.js + Express Backend (backend/server.js + engineManager.js)
        │  stdin JSON lines      ▲  stdout JSON lines (unbuffered)
        ▼                        │
C Synchronization Engine (engine/main.c + engine/synchronization.c)
        │
        ▼  POSIX Pthreads, Mutex, CondVars, Semaphores
Operating System Scheduler
```

- **Source of Truth**: The C engine owns all buffer slots, `in`/`out` pointers, counters, mutex state, and semaphore operations.
- **Process Isolation**: `EngineManager` ensures a single C child process instance, handles unexpected exits, and cleanly joins/kills the child on shutdown.

---

## 8. Hardware and Software Requirements

### Hardware Requirements
- **Processor**: x86_64 multi-core CPU (recommended 2+ cores to observe true concurrent thread interleaving).
- **RAM**: Minimum 4 GB (8 GB recommended).
- **Disk Space**: ~500 MB for toolchain, Node.js packages, and build artifacts.

### Software Requirements
- **Operating System**: Windows 10/11 (with MinGW-w64 WinLibs POSIX UCRT GCC) or Linux / WSL2 Ubuntu.
- **C Compiler**: GCC 16.2.0 (`BrechtSanders.WinLibs.POSIX.UCRT` with `winpthreads`) or GCC on Linux/WSL2.
- **Runtime**: Node.js v26.4.0 (or Node.js v18+) and npm.
- **Backend Frameworks**: Express (`^4.21.2`), CORS (`^2.8.5`).
- **Frontend Frameworks**: React (`^19.1.0`), Vite (`^6.3.5`), Lucide React (`^0.511.0`).
- **IDE**: Visual Studio Code.

---

## 9. Algorithms
See detailed pseudocode and step-gate logic in [algorithms.md](algorithms.md).

---

## 10. Flowcharts
See Mermaid architecture, Producer, Consumer, and sequence diagrams in [flowchart.md](flowchart.md).

---

## 11. C Implementation Explanation & Synchronization Functions

The C engine is split into `engine/synchronization.h`, `engine/synchronization.c`, and `engine/main.c`.

### Key C Synchronization Functions Explained

| Function / Primitive | Purpose in Simulator |
|---|---|
| `pthread_create(&tid, NULL, fn, arg)` | Spawns real OS worker threads for `producer_worker` and `consumer_worker` (and race demo threads). |
| `pthread_join(tid, NULL)` | Blocks the controller during `RESET` or `SHUTDOWN` until worker threads finish exiting cleanly, preventing resource leaks. |
| `pthread_mutex_init(&m, NULL)` | Initializes `buffer_mutex` (CS guard), `ctrl_mutex` (lifecycle/flags), `emit_mutex` (stdout serialization), and `race_mutex`. |
| `pthread_mutex_lock(&m)` | Acquires exclusive ownership of `buffer_mutex` before modifying `buffer[]`, `in_index`, `out_index`, or `buffer_count`. |
| `pthread_mutex_trylock(&m)` | Non-blocking check used before `pthread_mutex_lock` so the engine can emit an accurate `BLOCKED` status if the mutex is currently held by the other thread. |
| `pthread_mutex_unlock(&m)` | Releases `buffer_mutex` upon exiting the critical section. |
| `sem_init(&sem, 0, val)` | Initializes process-private POSIX semaphores: `empty_sem = capacity`, `full_sem = 0`. |
| `sem_trywait(&sem)` | Probes whether a slot/item is immediately available; if `EAGAIN`, sets thread state to `BLOCKED` with reason before calling blocking `sem_wait`. |
| `sem_wait(&sem)` | Atomically decrements the semaphore or suspends the calling thread until another thread calls `sem_post`. |
| `sem_post(&sem)` | Atomically increments the semaphore and wakes a waiting thread (also used as a wakeup sentinel on completion/stop). |
| `sem_getvalue(&sem, &val)` | Queries the raw OS semaphore integer for diagnostic display alongside atomic logical buffer counters. |
| `sem_destroy(&sem)` | Releases semaphore resources cleanly during `RESET` and `engine_destroy()`. |
| `pthread_cond_wait(&cond, &m)` | Suspends a thread at the `step_cond` gate (Step Mode) or `ctrl_cond` (Paused/Disabled) while atomically releasing `ctrl_mutex`. |
| `pthread_cond_timedwait(&cond, &m, &ts)` | Implements interruptible production/consumption delays (`producer_delay_ms`, `consumer_delay_ms`) that wake instantaneously on `PAUSE`, `RESET`, or speed slider adjustments. |
| `pthread_cond_broadcast(&cond)` | Wakes waiting threads immediately when resuming, stepping, updating speeds, or shutting down. |
| `sched_yield()` | Used in the isolated unsynchronized Race Condition Lab to expose OS thread interleavings during read-modify-write loops. |

### Lock Ordering Guarantee
To prevent internal deadlocks, the engine enforces a strict lock hierarchy:
`buffer_mutex` (outermost) $\rightarrow$ `ctrl_mutex` $\rightarrow$ `emit_mutex` (innermost).
Snapshot readers (`engine_emit_state`) lock only `ctrl_mutex` $\rightarrow$ `emit_mutex` using mirrored buffer state, so snapshots never block even if a worker thread holds `buffer_mutex` in Step-by-Step mode.

---

## 12. Multithreading Explanation
A process can contain multiple **threads** sharing the same address space (global/heap memory) while each maintains its own stack and register context. In our engine, `main()` runs the stdin command loop while `producer_worker` and `consumer_worker` execute concurrently on separate `pthread_t` OS threads. Because they share the `SyncEngine` structure in memory, the OS scheduler can preempt either thread at any instruction boundary—making synchronization essential.

---

## 13. Mutex Explanation
A **Mutex** (Mutual Exclusion Lock) ensures that at most one thread executes inside the Critical Section at any moment. In our simulator, `buffer_mutex` guards the circular buffer array and its `in_index`, `out_index`, and `buffer_count` fields. When Producer holds `buffer_mutex`, the dashboard's center hub and Synchronization Monitor immediately display `LOCKED (PRODUCER)`, and if Consumer attempts `LOCK_MUTEX` concurrently, Consumer transitions to `BLOCKED` until Producer calls `pthread_mutex_unlock(&buffer_mutex)`.

---

## 14. Semaphore Explanation
A **Counting Semaphore** maintains a non-negative integer counter manipulated atomically via `sem_wait()` ($P$, decrement/wait) and `sem_post()` ($V$, increment/signal). Unlike a mutex, semaphores do not require the same thread to post and wait:
- **`empty_sem`** starts at `capacity` ($N$): Producer decrements it before inserting; Consumer increments it after removing. When `empty_sem == 0`, Producer blocks (`Buffer is full`).
- **`full_sem`** starts at `0`: Consumer decrements it before removing; Producer increments it after inserting. When `full_sem == 0`, Consumer blocks (`Buffer is empty`).

---

## 15. Race Condition Explanation
A **Race Condition** occurs when two or more threads perform a non-atomic **read-modify-write** sequence on shared data without mutual exclusion:
1. Thread A reads `counter = 100`.
2. OS preempts Thread A; Thread B reads `counter = 100`.
3. Thread A writes `101`; Thread B writes `101`.
4. Two increments occurred, but the counter increased by only `1` (one **lost update**).

Our **Race Condition Lab** demonstrates this safely on a separate `volatile long long` counter. In observed execution (`4 threads x 50,000 iterations = 200,000 expected`):
- **Unsynchronized**: Actual = `99,695` (`100,305` lost updates, `1 ms`).
- **Mutex Protected**: Actual = `200,000` (`0` lost updates, `8 ms`).

---

## 16. Screenshots of the Running Application

### 16.1 Live Dashboard During Concurrent Execution
![Live Running Dashboard](screenshots/01-dashboard-running.png)

### 16.2 Step-by-Step Execution Mode (Mutex Locked Inside Critical Section)
![Step Mode Mutex Locked](screenshots/02-step-mode-mutex.png)

### 16.3 Race Condition Educational Lab (Mutex vs Unsynchronized Comparison)
![Race Condition Lab](screenshots/03-race-condition-lab.png)

### 16.4 Responsive Mobile Viewport Layout
![Mobile Responsive View](screenshots/04-mobile-responsive.png)

---

## 17. Test Cases and Results

All 14 required test scenarios were executed automatically against the compiled C engine (`tests/test_c_engine.mjs`), the Express/SSE backend (`tests/test_backend_e2e.mjs`), and the live React UI in headless Google Chrome (`verify_ui.mjs`).

| Test ID | Scenario | Verification Method | Result |
|---|---|---|---|
| TEST 1 | Normal production & consumption | `test_c_engine.mjs` | **PASS** (10/10 items, 0 lost, 0 duplicates) |
| TEST 2 | Producer faster than Consumer | `test_c_engine.mjs` | **PASS** (buffer reached capacity=3, no overflow) |
| TEST 3 | Consumer faster than Producer | `test_c_engine.mjs` | **PASS** (no underflow, count >= 0 always) |
| TEST 4 | Buffer full & Producer waits | `test_c_engine.mjs` | **PASS** (`Producer blocked: buffer is full` emitted) |
| TEST 5 | Buffer empty & Consumer waits | `test_c_engine.mjs` | **PASS** (`Consumer blocked: buffer is empty` emitted) |
| TEST 6 | Pause and Resume | `test_c_engine.mjs` | **PASS** (threads paused promptly & completed on resume) |
| TEST 7 | Reset and Restart | `test_c_engine.mjs` | **PASS** (buffer/semaphores reset, restarted cleanly) |
| TEST 8 | Buffer capacities (3–10) & validation | `test_c_engine.mjs` | **PASS** (3 & 10 worked; invalid 2 & live resize rejected) |
| TEST 9 | Maximum production count | `test_c_engine.mjs` | **PASS** (stopped cleanly at configured `max_items`) |
| TEST 10 | Graceful shutdown while blocked | `test_c_engine.mjs` | **PASS** (unblocked Consumer, exited code 0 in 17ms) |
| TEST 11 | Frontend & Backend SSE communication | `test_backend_e2e.mjs` + Chrome | **PASS** (SSE `init`/`STATE`/`EVENT` & UI rendered) |
| TEST 12 | Live sync values & event logs | `test_backend_e2e.mjs` + Chrome | **PASS** (live slots, mutex, semaphores, clear log) |
| TEST 13 | Step-by-step execution | `test_c_engine.mjs` + Chrome | **PASS** (atomic gate steps & mutex lock visible) |
| TEST 14 | Race condition demonstration | `test_c_engine.mjs` + `test_backend_e2e.mjs` + Chrome | **PASS** (unsync lost 100,305; mutex lost 0) |

---

## 18. Conclusion
The Interactive Producer–Consumer Synchronization Simulator successfully bridges low-level **C POSIX Operating Systems programming** with a modern **Node.js SSE + React web interface**. Every synchronization invariant—mutual exclusion, bounded-buffer capacity enforcement, blocking on empty/full states, deadlock-free shutdown, step-by-step inspection, and empirical race condition reproduction—is executed by real OS threads and verified through automated tests and browser inspection.

---

## 19. Future Enhancements
1. **Multiple Producers & Multiple Consumers ($M$ Producers, $N$ Consumers)** with per-thread color coding and thread ID tracking.
2. **Reader–Writer & Dining Philosophers Modules** integrated into the same C engine and dashboard shell.
3. **Exportable Lab Reports (CSV/JSON)** of execution timelines for student lab submissions.
4. **CPU Core Affinity & Scheduling Trace** visualizing thread context switches across OS cores.
