# Flowcharts — Producer–Consumer Synchronization Simulator

## 1. End-to-End System Architecture

```mermaid
flowchart LR
    UI["React Frontend Dashboard\n(Vite + Lucide Icons)"]
    API["Node.js + Express Backend\n(REST API + SSE Stream)"]
    ENG["C Synchronization Engine\n(POSIX pthreads, mutex, semaphores)"]
    OS["Operating System Kernel\n(Thread Scheduling & Locks)"]

    UI -- "HTTP POST Commands" --> API
    API -- "SSE Live Events & State" --> UI
    API -- "stdin JSON Commands" --> ENG
    ENG -- "stdout JSON Snapshots & Events" --> API
    ENG <--> OS
```

---

## 2. Producer Thread Flowchart

```mermaid
flowchart TD
    P0([Start Producer Thread]) --> P1{"Paused, Disabled,\nor Stopped?"}
    P1 -- Stopped --> PExit([Exit Thread])
    P1 -- "Paused / Disabled" --> PWait["Wait on ctrl_cond"] --> P1
    P1 -- Active --> P2{"Reached\nmax_items?"}
    P2 -- Yes --> PDone["Set producer_done = 1\nsem_post(&full_sem) sentinel"] --> PExit
    P2 -- No --> P3["Create Item (ITEM-XXX)\nOutside Critical Section"]
    P3 --> P4["sem_wait(&empty_sem)\nWait if Buffer Full"]
    P4 --> P5["pthread_mutex_lock(&buffer_mutex)\nEnter Critical Section"]
    P5 --> P6["buffer[in] = item\nin = (in + 1) % capacity\ncount++"]
    P6 --> P7["pthread_mutex_unlock(&buffer_mutex)\nLeave Critical Section"]
    P7 --> P8["sem_post(&full_sem)\nSignal Item Available"]
    P8 --> P1
```

---

## 3. Consumer Thread Flowchart

```mermaid
flowchart TD
    C0([Start Consumer Thread]) --> C1{"Paused, Disabled,\nor Stopped?"}
    C1 -- Stopped --> CExit([Exit Thread])
    C1 -- "Paused / Disabled" --> CWait["Wait on ctrl_cond"] --> C1
    C1 -- Active --> C2{"producer_done AND\nbuffer_count == 0?"}
    C2 -- Yes --> CExit
    C2 -- No --> C3["sem_wait(&full_sem)\nWait if Buffer Empty"]
    C3 --> C4{"Stopped or\nDone & Empty?"}
    C4 -- Yes --> CExit
    C4 -- No --> C5["pthread_mutex_lock(&buffer_mutex)\nEnter Critical Section"]
    C5 --> C6["item = buffer[out]\nout = (out + 1) % capacity\ncount--"]
    C6 --> C7["pthread_mutex_unlock(&buffer_mutex)\nLeave Critical Section"]
    C7 --> C8["sem_post(&empty_sem)\nSignal Empty Slot"]
    C8 --> C9["Consume Item\nOutside Critical Section"]
    C9 --> C1
```

---

## 4. Semaphore & Mutex Coordination Sequence

```mermaid
sequenceDiagram
    participant P as Producer Thread
    participant E as empty_sem (init=N)
    participant M as buffer_mutex
    participant B as Circular Buffer
    participant F as full_sem (init=0)
    participant C as Consumer Thread

    P->>E: sem_wait(&empty_sem)
    P->>M: pthread_mutex_lock(&buffer_mutex)
    P->>B: Insert item at buffer[in]
    P->>M: pthread_mutex_unlock(&buffer_mutex)
    P->>F: sem_post(&full_sem)

    C->>F: sem_wait(&full_sem)
    C->>M: pthread_mutex_lock(&buffer_mutex)
    C->>B: Remove item from buffer[out]
    C->>M: pthread_mutex_unlock(&buffer_mutex)
    C->>E: sem_post(&empty_sem)
```
