# Algorithms — Producer–Consumer Synchronization Simulator

This document presents the exact algorithms implemented in the C POSIX synchronization engine (`engine/synchronization.c`).

---

## 1. Initialization Algorithm

1. Allocate and clear `SyncEngine` state.
2. Set `capacity` (default `5`, valid range `3..10`), `max_items` (default `12`, `0` = unlimited), `in_index = 0`, `out_index = 0`, `buffer_count = 0`, `total_produced = 0`, `total_consumed = 0`, `next_item_id = 1`.
3. Initialize POSIX mutexes and condition variables:
   - `pthread_mutex_init(&buffer_mutex, NULL)` (Critical Section guard)
   - `pthread_mutex_init(&ctrl_mutex, NULL)` (Control & state flags)
   - `pthread_mutex_init(&emit_mutex, NULL)` (Atomic JSON stdout logging)
   - `pthread_mutex_init(&race_mutex, NULL)` (Isolated Race Condition demo lock)
   - `pthread_cond_init(&ctrl_cond, NULL)` and `pthread_cond_init(&step_cond, NULL)`
4. Initialize POSIX counting semaphores:
   - `sem_init(&empty_sem, 0, capacity)` — represents available empty slots.
   - `sem_init(&full_sem, 0, 0)` — represents filled slots ready to consume.

---

## 2. Producer Thread Algorithm

```text
LOOP forever:
  1. Wait on ctrl_cond while (producer_paused OR NOT producer_enabled) AND NOT stop_requested.
  2. If stop_requested OR (max_items > 0 AND next_item_id > max_items), exit loop.
  3. [Step Gate: PRODUCE_ITEM]
     Generate identifiable item: item_id = next_item_id++, label = "ITEM-XXX".
     In continuous mode, perform interruptible timed wait for producer_delay_ms.
  4. [Step Gate: WAIT_EMPTY]
     Try sem_trywait(&empty_sem):
       If EAGAIN (buffer full):
         Mark producer_state = BLOCKED ("Buffer is full; empty_sem == 0").
         Emit WAITING event and STATE snapshot.
         Call blocking sem_wait(&empty_sem).
     If stop_requested, exit loop.
     If paused/disabled during wait, call sem_post(&empty_sem) and return to Step 1.
  5. [Step Gate: LOCK_MUTEX]
     Try pthread_mutex_trylock(&buffer_mutex):
       If EBUSY:
         Mark producer_state = BLOCKED ("Waiting for buffer_mutex").
         Call blocking pthread_mutex_lock(&buffer_mutex).
     Record mutex_owner = "PRODUCER", critical_section_active = 1.
  6. [Step Gate: INSERT_BUFFER]  <-- CRITICAL SECTION
     buffer[in_index] = item
     in_index = (in_index + 1) % capacity
     buffer_count = buffer_count + 1
     total_produced = total_produced + 1
     Update mirror snapshot under ctrl_mutex.
  7. [Step Gate: UNLOCK_MUTEX]
     Clear mutex_owner = "NONE", critical_section_active = 0.
     Call pthread_mutex_unlock(&buffer_mutex).
  8. [Step Gate: POST_FULL]
     Call sem_post(&full_sem) to wake Consumer if waiting.
END LOOP

On normal exit:
  Set producer_done = 1, producer_state = COMPLETED.
  Call sem_post(&full_sem) as completion wakeup sentinel so Consumer never blocks indefinitely.
```

---

## 3. Consumer Thread Algorithm

```text
LOOP forever:
  1. Wait on ctrl_cond while (consumer_paused OR NOT consumer_enabled) AND NOT stop_requested.
  2. If stop_requested OR (producer_done AND buffer_count == 0), exit loop.
  3. [Step Gate: WAIT_FULL]
     Try sem_trywait(&full_sem):
       If EAGAIN:
         If producer_done AND buffer_count == 0, exit loop.
         Mark consumer_state = BLOCKED ("Buffer is empty; full_sem == 0").
         Emit WAITING event and STATE snapshot.
         Call blocking sem_wait(&full_sem).
     If stop_requested OR (producer_done AND buffer_count == 0), exit loop.
     If paused/disabled during wait, call sem_post(&full_sem) and return to Step 1.
  4. [Step Gate: LOCK_MUTEX]
     Try pthread_mutex_trylock(&buffer_mutex):
       If EBUSY:
         Mark consumer_state = BLOCKED ("Waiting for buffer_mutex").
         Call blocking pthread_mutex_lock(&buffer_mutex).
     Record mutex_owner = "CONSUMER", critical_section_active = 1.
  5. [Step Gate: REMOVE_BUFFER]  <-- CRITICAL SECTION
     If buffer_count == 0 (sentinel wakeup), unlock mutex and break if producer_done.
     item = buffer[out_index]
     Clear buffer[out_index]
     out_index = (out_index + 1) % capacity
     buffer_count = buffer_count - 1
     total_consumed = total_consumed + 1
     Update mirror snapshot under ctrl_mutex.
  6. [Step Gate: UNLOCK_MUTEX]
     Clear mutex_owner = "NONE", critical_section_active = 0.
     Call pthread_mutex_unlock(&buffer_mutex).
  7. [Step Gate: POST_EMPTY]
     Call sem_post(&empty_sem) to wake Producer if waiting.
  8. [Step Gate: CONSUME_ITEM]
     Process removed item outside critical section.
     In continuous mode, perform interruptible timed wait for consumer_delay_ms.
END LOOP
```

---

## 4. Safe Shutdown & Deadlock Prevention Algorithm

1. Set `stop_requested = 1`, `producer_paused = 0`, `consumer_paused = 0` under `ctrl_mutex`.
2. Broadcast `ctrl_cond` and `step_cond` to release any threads paused or waiting at step gates.
3. Call `sem_post(&empty_sem)` and `sem_post(&full_sem)` to unblock threads sleeping inside `sem_wait()`.
4. Call `pthread_join(producer_thread, NULL)` and `pthread_join(consumer_thread, NULL)`.
5. Strict Lock Hierarchy (`buffer_mutex` -> `ctrl_mutex` -> `emit_mutex`) guarantees circular wait can never occur.

---

## 5. Controlled Race Condition Experiment Algorithm

1. Initialize `volatile long long shared_counter = 0`.
2. Spawn `N` (`2..8`) POSIX `pthread_t` worker threads, each performing `K` iterations:
   - **Unsynchronized (`use_mutex == 0`)**:
     Read `tmp = *counter`, yield CPU periodically via `sched_yield()`, write `*counter = tmp + 1`. Concurrent read-modify-write interleavings cause lost updates (`actual < N * K`).
   - **Synchronized (`use_mutex == 1`)**:
     `pthread_mutex_lock(&race_mutex)`, increment `*counter`, `pthread_mutex_unlock(&race_mutex)`. Always yields `actual == N * K` (`lost_updates == 0`).
3. Join all worker threads and report `expected`, `actual`, `lost_updates`, and elapsed `duration_ms`.
