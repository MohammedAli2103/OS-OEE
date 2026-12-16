#include "synchronization.h"

#include <ctype.h>
#include <errno.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#ifdef _WIN32
#include <windows.h>
#else
#include <unistd.h>
#endif

long long engine_now_ms(void) {
#ifdef _WIN32
    FILETIME ft;
    ULARGE_INTEGER uli;
    GetSystemTimeAsFileTime(&ft);
    uli.LowPart = ft.dwLowDateTime;
    uli.HighPart = ft.dwHighDateTime;
    /* Convert Windows FILETIME (100ns intervals since 1601) to Unix epoch ms */
    return (long long)((uli.QuadPart - 116444736000000000ULL) / 10000ULL);
#else
    struct timespec ts;
    clock_gettime(CLOCK_REALTIME, &ts);
    return (long long)ts.tv_sec * 1000LL + (long long)(ts.tv_nsec / 1000000LL);
#endif
}

static void make_abs_timeout_ms(struct timespec *ts, int ms) {
    clock_gettime(CLOCK_REALTIME, ts);
    long long nsec = (long long)ts->tv_nsec + (long long)ms * 1000000LL;
    ts->tv_sec += (time_t)(nsec / 1000000000LL);
    ts->tv_nsec = (long)(nsec % 1000000000LL);
}

const char *sim_status_str(SimStatus s) {
    switch (s) {
        case SIM_IDLE: return "IDLE";
        case SIM_RUNNING: return "RUNNING";
        case SIM_PAUSED: return "PAUSED";
        case SIM_STEP: return "STEP";
        case SIM_COMPLETED: return "COMPLETED";
        case SIM_STOPPED: return "STOPPED";
        default: return "UNKNOWN";
    }
}

const char *thread_state_str(ThreadState s) {
    switch (s) {
        case THREAD_IDLE: return "IDLE";
        case THREAD_CREATED: return "CREATED";
        case THREAD_RUNNING: return "RUNNING";
        case THREAD_WAITING: return "WAITING";
        case THREAD_BLOCKED: return "BLOCKED";
        case THREAD_PAUSED: return "PAUSED";
        case THREAD_COMPLETED: return "COMPLETED";
        case THREAD_DISABLED: return "DISABLED";
        default: return "UNKNOWN";
    }
}

static void write_json_escaped(FILE *out, const char *s) {
    fputc('"', out);
    if (s) {
        for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
            unsigned char c = *p;
            if (c == '"') fputs("\\\"", out);
            else if (c == '\\') fputs("\\\\", out);
            else if (c == '\b') fputs("\\b", out);
            else if (c == '\f') fputs("\\f", out);
            else if (c == '\n') fputs("\\n", out);
            else if (c == '\r') fputs("\\r", out);
            else if (c == '\t') fputs("\\t", out);
            else if (c < 0x20) fprintf(out, "\\u%04x", c);
            else fputc(c, out);
        }
    }
    fputc('"', out);
}

static void sync_mirror_locked(SyncEngine *eng) {
    /* Caller MUST hold ctrl_mutex (and buffer_mutex if buffer is active) */
    eng->mirror_capacity = eng->capacity;
    eng->mirror_in = eng->in_index;
    eng->mirror_out = eng->out_index;
    eng->mirror_count = eng->buffer_count;
    eng->mirror_produced = eng->total_produced;
    eng->mirror_consumed = eng->total_consumed;
    for (int i = 0; i < MAX_CAPACITY; i++) {
        eng->mirror_slots[i] = eng->buffer[i];
    }
}

static void reset_buffer_and_sems_internal(SyncEngine *eng) {
    if (eng->sem_initialized) {
        sem_destroy(&eng->empty_sem);
        sem_destroy(&eng->full_sem);
        eng->sem_initialized = 0;
    }

    eng->in_index = 0;
    eng->out_index = 0;
    eng->buffer_count = 0;
    eng->total_produced = 0;
    eng->total_consumed = 0;
    eng->next_item_id = 1;
    eng->producer_done = 0;
    eng->stop_requested = 0;

    for (int i = 0; i < MAX_CAPACITY; i++) {
        eng->buffer[i].occupied = 0;
        eng->buffer[i].item_id = 0;
        eng->buffer[i].label[0] = '\0';
        eng->buffer[i].produced_at_ms = 0;
    }

    sem_init(&eng->empty_sem, 0, (unsigned int)eng->capacity);
    sem_init(&eng->full_sem, 0, 0);
    eng->sem_initialized = 1;

    eng->mutex_locked = 0;
    snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
    eng->critical_section_active = 0;
    eng->critical_section_detail[0] = '\0';
    snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "Initialized empty=%d, full=0", eng->capacity);
    snprintf(eng->last_buffer_action, sizeof(eng->last_buffer_action), "NONE");
    eng->last_buffer_slot = -1;
    eng->last_buffer_item[0] = '\0';

    eng->producer_state = eng->producer_enabled ? THREAD_IDLE : THREAD_DISABLED;
    eng->consumer_state = eng->consumer_enabled ? THREAD_IDLE : THREAD_DISABLED;
    snprintf(eng->producer_op, sizeof(eng->producer_op), "IDLE");
    snprintf(eng->consumer_op, sizeof(eng->consumer_op), "IDLE");
    eng->producer_wait_reason[0] = '\0';
    eng->consumer_wait_reason[0] = '\0';
    eng->producer_last_item_id = 0;
    eng->consumer_last_item_id = 0;
    eng->step_permit_prod = 0;
    eng->step_permit_cons = 0;
    eng->last_stepped_actor = 0;
    eng->producer_paused = 0;
    eng->consumer_paused = 0;
    eng->sim_status = SIM_IDLE;

    sync_mirror_locked(eng);
}

int engine_init(SyncEngine *eng) {
    memset(eng, 0, sizeof(*eng));
    eng->capacity = DEFAULT_CAPACITY;
    eng->max_items = DEFAULT_MAX_ITEMS;
    eng->producer_delay_ms = DEFAULT_PRODUCER_DELAY_MS;
    eng->consumer_delay_ms = DEFAULT_CONSUMER_DELAY_MS;
    eng->cs_delay_ms = DEFAULT_CS_DELAY_MS;
    eng->producer_enabled = 1;
    eng->consumer_enabled = 1;

    if (pthread_mutex_init(&eng->buffer_mutex, NULL) != 0) return -1;
    if (pthread_mutex_init(&eng->ctrl_mutex, NULL) != 0) return -1;
    if (pthread_mutex_init(&eng->emit_mutex, NULL) != 0) return -1;
    if (pthread_mutex_init(&eng->race_mutex, NULL) != 0) return -1;
    if (pthread_cond_init(&eng->ctrl_cond, NULL) != 0) return -1;
    if (pthread_cond_init(&eng->step_cond, NULL) != 0) return -1;

    reset_buffer_and_sems_internal(eng);
    return 0;
}

static void stop_and_join_threads(SyncEngine *eng) {
    pthread_t prod = eng->producer_thread;
    pthread_t cons = eng->consumer_thread;
    int prod_active = 0;
    int cons_active = 0;

    pthread_mutex_lock(&eng->ctrl_mutex);
    prod_active = eng->producer_thread_active;
    cons_active = eng->consumer_thread_active;
    if (prod_active || cons_active) {
        eng->stop_requested = 1;
        eng->producer_paused = 0;
        eng->consumer_paused = 0;
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_cond_broadcast(&eng->step_cond);
        if (eng->sem_initialized) {
            sem_post(&eng->empty_sem);
            sem_post(&eng->full_sem);
        }
    }
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (prod_active) {
        pthread_join(prod, NULL);
    }
    if (cons_active) {
        pthread_join(cons, NULL);
    }

    pthread_mutex_lock(&eng->ctrl_mutex);
    eng->producer_thread_active = 0;
    eng->consumer_thread_active = 0;
    pthread_mutex_unlock(&eng->ctrl_mutex);
}

void engine_destroy(SyncEngine *eng) {
    stop_and_join_threads(eng);
    if (eng->sem_initialized) {
        sem_destroy(&eng->empty_sem);
        sem_destroy(&eng->full_sem);
        eng->sem_initialized = 0;
    }
    pthread_cond_destroy(&eng->step_cond);
    pthread_cond_destroy(&eng->ctrl_cond);
    pthread_mutex_destroy(&eng->race_mutex);
    pthread_mutex_destroy(&eng->emit_mutex);
    pthread_mutex_destroy(&eng->ctrl_mutex);
    pthread_mutex_destroy(&eng->buffer_mutex);
}

void engine_emit_state(SyncEngine *eng) {
    /* Lock order: ctrl_mutex -> emit_mutex (NEVER buffer_mutex) */
    pthread_mutex_lock(&eng->ctrl_mutex);

    int empty_os = 0;
    int full_os = 0;
    if (eng->sem_initialized) {
        sem_getvalue(&eng->empty_sem, &empty_os);
        sem_getvalue(&eng->full_sem, &full_os);
    }

    SimStatus sim_status = eng->sim_status;
    int step_mode = eng->step_mode;
    int cap = eng->mirror_capacity;
    int max_items = eng->max_items;
    int count = eng->mirror_count;
    int in_idx = eng->mirror_in;
    int out_idx = eng->mirror_out;
    int total_prod = eng->mirror_produced;
    int total_cons = eng->mirror_consumed;

    ThreadState p_state = eng->producer_state;
    int p_en = eng->producer_enabled;
    int p_paused = eng->producer_paused;
    int p_delay = eng->producer_delay_ms;
    char p_op[64], p_wait[128];
    snprintf(p_op, sizeof(p_op), "%s", eng->producer_op);
    snprintf(p_wait, sizeof(p_wait), "%s", eng->producer_wait_reason);
    int p_last = eng->producer_last_item_id;

    ThreadState c_state = eng->consumer_state;
    int c_en = eng->consumer_enabled;
    int c_paused = eng->consumer_paused;
    int c_delay = eng->consumer_delay_ms;
    char c_op[64], c_wait[128];
    snprintf(c_op, sizeof(c_op), "%s", eng->consumer_op);
    snprintf(c_wait, sizeof(c_wait), "%s", eng->consumer_wait_reason);
    int c_last = eng->consumer_last_item_id;

    int mutex_locked = eng->mutex_locked;
    char mutex_owner[16];
    snprintf(mutex_owner, sizeof(mutex_owner), "%s", eng->mutex_owner);
    int cs_active = eng->critical_section_active;
    char cs_detail[128];
    snprintf(cs_detail, sizeof(cs_detail), "%s", eng->critical_section_detail);
    char last_sem[64];
    snprintf(last_sem, sizeof(last_sem), "%s", eng->last_sem_op);
    char last_buf_act[16], last_buf_item[32];
    snprintf(last_buf_act, sizeof(last_buf_act), "%s", eng->last_buffer_action);
    int last_buf_slot = eng->last_buffer_slot;
    snprintf(last_buf_item, sizeof(last_buf_item), "%s", eng->last_buffer_item);
    int cs_delay = eng->cs_delay_ms;

    BufferSlot slots[MAX_CAPACITY];
    for (int i = 0; i < cap; i++) {
        slots[i] = eng->mirror_slots[i];
    }

    pthread_mutex_lock(&eng->emit_mutex);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    long long ts = engine_now_ms();
    int empty_logical = cap - count;
    if (empty_logical < 0) empty_logical = 0;
    int full_logical = count;

    printf("{\"type\":\"STATE\",\"timestamp_ms\":%lld,\"sim_status\":", ts);
    write_json_escaped(stdout, sim_status_str(sim_status));
    printf(",\"step_mode\":%s,\"capacity\":%d,\"max_items\":%d,\"cs_delay_ms\":%d,"
           "\"buffer_count\":%d,\"in_index\":%d,\"out_index\":%d,"
           "\"total_produced\":%d,\"total_consumed\":%d,",
           step_mode ? "true" : "false", cap, max_items, cs_delay,
           count, in_idx, out_idx, total_prod, total_cons);

    printf("\"producer\":{\"state\":");
    write_json_escaped(stdout, thread_state_str(p_state));
    printf(",\"enabled\":%s,\"paused\":%s,\"delay_ms\":%d,\"current_op\":",
           p_en ? "true" : "false", p_paused ? "true" : "false", p_delay);
    write_json_escaped(stdout, p_op);
    printf(",\"wait_reason\":");
    write_json_escaped(stdout, p_wait);
    printf(",\"last_item_id\":%d},", p_last);

    printf("\"consumer\":{\"state\":");
    write_json_escaped(stdout, thread_state_str(c_state));
    printf(",\"enabled\":%s,\"paused\":%s,\"delay_ms\":%d,\"current_op\":",
           c_en ? "true" : "false", c_paused ? "true" : "false", c_delay);
    write_json_escaped(stdout, c_op);
    printf(",\"wait_reason\":");
    write_json_escaped(stdout, c_wait);
    printf(",\"last_item_id\":%d},", c_last);

    printf("\"sync\":{\"mutex_locked\":%s,\"mutex_owner\":", mutex_locked ? "true" : "false");
    write_json_escaped(stdout, mutex_owner);
    printf(",\"critical_section_active\":%s,\"critical_section_detail\":", cs_active ? "true" : "false");
    write_json_escaped(stdout, cs_detail);
    printf(",\"empty_sem_logical\":%d,\"full_sem_logical\":%d,"
           "\"empty_sem_os\":%d,\"full_sem_os\":%d,\"last_sem_op\":",
           empty_logical, full_logical, empty_os, full_os);
    write_json_escaped(stdout, last_sem);
    printf("},\"last_buffer_op\":{\"action\":");
    write_json_escaped(stdout, last_buf_act);
    printf(",\"slot\":%d,\"item\":", last_buf_slot);
    write_json_escaped(stdout, last_buf_item);
    printf("},\"slots\":[");

    for (int i = 0; i < cap; i++) {
        if (i > 0) fputc(',', stdout);
        printf("{\"index\":%d,\"occupied\":%s,\"item_id\":%d,\"label\":",
               i, slots[i].occupied ? "true" : "false", slots[i].item_id);
        write_json_escaped(stdout, slots[i].label);
        printf(",\"produced_at_ms\":%lld}", slots[i].produced_at_ms);
    }
    printf("]}\n");
    fflush(stdout);

    pthread_mutex_unlock(&eng->emit_mutex);
}

void engine_emit_event_rich(
    SyncEngine *eng,
    const char *category,
    const char *actor,
    const char *message,
    const char *detail,
    const char *step_explanation,
    const char *os_concept,
    const char *next_step_hint
) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    long long seq = ++eng->event_seq;
    pthread_mutex_lock(&eng->emit_mutex);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    long long ts = engine_now_ms();
    printf("{\"type\":\"EVENT\",\"seq\":%lld,\"timestamp_ms\":%lld,\"category\":", seq, ts);
    write_json_escaped(stdout, category);
    printf(",\"actor\":");
    write_json_escaped(stdout, actor);
    printf(",\"message\":");
    write_json_escaped(stdout, message);
    printf(",\"detail\":");
    write_json_escaped(stdout, detail ? detail : "");
    printf(",\"step_explanation\":");
    write_json_escaped(stdout, step_explanation ? step_explanation : "");
    printf(",\"os_concept\":");
    write_json_escaped(stdout, os_concept ? os_concept : "");
    printf(",\"next_step_hint\":");
    write_json_escaped(stdout, next_step_hint ? next_step_hint : "");
    printf("}\n");
    fflush(stdout);

    pthread_mutex_unlock(&eng->emit_mutex);
}

static const char *infer_os_concept(const char *category) {
    if (!category) return "Operating Systems";
    if (strcmp(category, "MUTEX") == 0) return "Mutual Exclusion (Mutex Lock)";
    if (strcmp(category, "SEMAPHORE") == 0) return "Counting Semaphores (empty / full)";
    if (strcmp(category, "BUFFER") == 0) return "Critical Section & Circular Buffer";
    if (strcmp(category, "WAITING") == 0) return "Blocking & Thread Coordination";
    if (strcmp(category, "PRODUCER") == 0) return "Producer Thread Execution";
    if (strcmp(category, "CONSUMER") == 0) return "Consumer Thread Execution";
    if (strcmp(category, "STEP") == 0) return "Controlled Synchronization Gate";
    if (strcmp(category, "ERROR") == 0) return "Error / Concurrency Hazard";
    return "Thread Lifecycle & Control";
}

void engine_emit_event(
    SyncEngine *eng,
    const char *category,
    const char *actor,
    const char *message,
    const char *detail,
    const char *step_explanation
) {
    engine_emit_event_rich(
        eng, category, actor, message, detail, step_explanation,
        infer_os_concept(category), ""
    );
}

/* Interruptible sleep using ctrl_cond; returns 1 if interrupted by stop/pause/disable */
static int interruptible_wait_ms(SyncEngine *eng, int ms, int is_producer) {
    if (ms <= 0) return 0;
    struct timespec target;
    make_abs_timeout_ms(&target, ms);

    pthread_mutex_lock(&eng->ctrl_mutex);
    while (!eng->stop_requested) {
        int paused = is_producer ? eng->producer_paused : eng->consumer_paused;
        int enabled = is_producer ? eng->producer_enabled : eng->consumer_enabled;
        if (paused || !enabled || eng->step_mode) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            return 1;
        }
        int rc = pthread_cond_timedwait(&eng->ctrl_cond, &eng->ctrl_mutex, &target);
        if (rc == ETIMEDOUT) {
            break;
        }
    }
    int stopped = eng->stop_requested;
    pthread_mutex_unlock(&eng->ctrl_mutex);
    return stopped ? 1 : 0;
}

static int wait_if_paused_or_disabled(SyncEngine *eng, int is_producer) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    while (!eng->stop_requested) {
        int paused = is_producer ? eng->producer_paused : eng->consumer_paused;
        int enabled = is_producer ? eng->producer_enabled : eng->consumer_enabled;
        if (!paused && enabled) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            return 0;
        }
        if (is_producer) {
            eng->producer_state = enabled ? THREAD_PAUSED : THREAD_DISABLED;
            snprintf(eng->producer_op, sizeof(eng->producer_op), "%s", enabled ? "PAUSED" : "DISABLED");
            snprintf(eng->producer_wait_reason, sizeof(eng->producer_wait_reason), "%s",
                     enabled ? "Paused by user" : "Producer disabled by user");
        } else {
            eng->consumer_state = enabled ? THREAD_PAUSED : THREAD_DISABLED;
            snprintf(eng->consumer_op, sizeof(eng->consumer_op), "%s", enabled ? "PAUSED" : "DISABLED");
            snprintf(eng->consumer_wait_reason, sizeof(eng->consumer_wait_reason), "%s",
                     enabled ? "Paused by user" : "Consumer disabled by user");
        }
        pthread_mutex_unlock(&eng->ctrl_mutex);
        engine_emit_state(eng);
        pthread_mutex_lock(&eng->ctrl_mutex);
        /* Re-check before waiting */
        paused = is_producer ? eng->producer_paused : eng->consumer_paused;
        enabled = is_producer ? eng->producer_enabled : eng->consumer_enabled;
        if (!eng->stop_requested && (paused || !enabled)) {
            pthread_cond_wait(&eng->ctrl_cond, &eng->ctrl_mutex);
        }
    }
    pthread_mutex_unlock(&eng->ctrl_mutex);
    return 1; /* stop_requested */
}

/* Step gate: if step_mode is active, waits until a step permit is granted.
   Returns 1 if stop_requested, 0 if cleared to execute this step. */
static int step_gate(SyncEngine *eng, int is_producer, const char *op_name, const char *explanation) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    while (!eng->stop_requested) {
        int paused = is_producer ? eng->producer_paused : eng->consumer_paused;
        int enabled = is_producer ? eng->producer_enabled : eng->consumer_enabled;
        if (paused || !enabled) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            if (wait_if_paused_or_disabled(eng, is_producer)) return 1;
            pthread_mutex_lock(&eng->ctrl_mutex);
            continue;
        }
        if (!eng->step_mode) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            return 0;
        }
        int *permit = is_producer ? &eng->step_permit_prod : &eng->step_permit_cons;
        if (*permit > 0) {
            (*permit)--;
            if (is_producer) {
                eng->producer_state = THREAD_RUNNING;
                snprintf(eng->producer_op, sizeof(eng->producer_op), "%s", op_name);
                eng->producer_wait_reason[0] = '\0';
            } else {
                eng->consumer_state = THREAD_RUNNING;
                snprintf(eng->consumer_op, sizeof(eng->consumer_op), "%s", op_name);
                eng->consumer_wait_reason[0] = '\0';
            }
            pthread_mutex_unlock(&eng->ctrl_mutex);
            return 0;
        }

        /* Waiting at step gate */
        if (is_producer) {
            eng->producer_state = THREAD_WAITING;
            snprintf(eng->producer_op, sizeof(eng->producer_op), "NEXT: %s", op_name);
            snprintf(eng->producer_wait_reason, sizeof(eng->producer_wait_reason),
                     "Step mode: waiting to execute %s", op_name);
        } else {
            eng->consumer_state = THREAD_WAITING;
            snprintf(eng->consumer_op, sizeof(eng->consumer_op), "NEXT: %s", op_name);
            snprintf(eng->consumer_wait_reason, sizeof(eng->consumer_wait_reason),
                     "Step mode: waiting to execute %s", op_name);
        }
        pthread_mutex_unlock(&eng->ctrl_mutex);
        (void)explanation;
        engine_emit_state(eng);
        pthread_mutex_lock(&eng->ctrl_mutex);
        if (!eng->stop_requested && eng->step_mode && *permit <= 0) {
            pthread_cond_wait(&eng->step_cond, &eng->ctrl_mutex);
        }
    }
    pthread_mutex_unlock(&eng->ctrl_mutex);
    return 1;
}

static void check_and_mark_sim_completed(SyncEngine *eng) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    if (!eng->stop_requested &&
        eng->producer_state == THREAD_COMPLETED &&
        eng->consumer_state == THREAD_COMPLETED) {
        eng->sim_status = SIM_COMPLETED;
    }
    pthread_mutex_unlock(&eng->ctrl_mutex);
}

static void *producer_worker(void *arg) {
    SyncEngine *eng = (SyncEngine *)arg;
    engine_emit_event(eng, "INFO", "PRODUCER", "Producer thread started",
                      "POSIX pthread_create initialized Producer worker", NULL);

    while (1) {
        if (wait_if_paused_or_disabled(eng, 1)) break;

        pthread_mutex_lock(&eng->ctrl_mutex);
        int reached_max = (eng->max_items > 0 && eng->next_item_id > eng->max_items);
        int delay_ms = eng->producer_delay_ms;
        pthread_mutex_unlock(&eng->ctrl_mutex);
        if (reached_max) break;

        /* 1. Produce item */
        if (step_gate(eng, 1, "PRODUCE_ITEM", "Producer generates a new identifiable item.")) break;

        pthread_mutex_lock(&eng->ctrl_mutex);
        if (eng->max_items > 0 && eng->next_item_id > eng->max_items) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            break;
        }
        int step_mode = eng->step_mode;
        delay_ms = eng->producer_delay_ms;
        eng->producer_state = THREAD_RUNNING;
        snprintf(eng->producer_op, sizeof(eng->producer_op), "PRODUCE_ITEM");
        eng->producer_wait_reason[0] = '\0';
        pthread_mutex_unlock(&eng->ctrl_mutex);
        engine_emit_state(eng);

        if (!step_mode && delay_ms > 0) {
            if (interruptible_wait_ms(eng, delay_ms, 1)) {
                /* Interrupted by pause/disable/step-mode/stop: re-evaluate loop cleanly */
                pthread_mutex_lock(&eng->ctrl_mutex);
                int stopped = eng->stop_requested;
                pthread_mutex_unlock(&eng->ctrl_mutex);
                if (stopped) break;
                continue;
            }
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        if (eng->stop_requested) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            break;
        }
        if (eng->max_items > 0 && eng->next_item_id > eng->max_items) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            break;
        }
        int item_id = eng->next_item_id++;
        char item_label[32];
        snprintf(item_label, sizeof(item_label), "ITEM-%03d", item_id);
        eng->producer_last_item_id = item_id;
        pthread_mutex_unlock(&eng->ctrl_mutex);

        char msg[96], det[128];
        snprintf(msg, sizeof(msg), "Producer created %s", item_label);
        snprintf(det, sizeof(det), "Generated item #%d outside critical section", item_id);
        engine_emit_event(eng, "PRODUCER", "PRODUCER", msg, det,
                          "Producer created a new item locally before requesting an empty buffer slot.");
        engine_emit_state(eng);

        /* 2. Wait on empty semaphore (may be retried if paused right after wakeup) */
        int acquired_empty = 0;
        while (!acquired_empty) {
            if (step_gate(eng, 1, "WAIT_EMPTY", "Producer calls sem_wait(&empty_sem) to claim an empty slot.")) {
                goto producer_exit;
            }

            if (sem_trywait(&eng->empty_sem) != 0) {
                pthread_mutex_lock(&eng->ctrl_mutex);
                eng->producer_state = THREAD_BLOCKED;
                snprintf(eng->producer_op, sizeof(eng->producer_op), "WAIT_EMPTY");
                snprintf(eng->producer_wait_reason, sizeof(eng->producer_wait_reason),
                         "Buffer is full (empty_sem == 0); blocked until Consumer frees a slot");
                snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_wait(&empty_sem) [BLOCKED]");
                pthread_mutex_unlock(&eng->ctrl_mutex);

                engine_emit_event(eng, "WAITING", "PRODUCER",
                                  "Producer blocked: buffer is full",
                                  "sem_wait(&empty_sem) waiting for Consumer to call sem_post(&empty_sem)",
                                  "Producer attempted sem_wait(&empty_sem) while buffer was full, so OS put Producer to sleep.");
                engine_emit_state(eng);

                sem_wait(&eng->empty_sem);
            }

            pthread_mutex_lock(&eng->ctrl_mutex);
            if (eng->stop_requested) {
                pthread_mutex_unlock(&eng->ctrl_mutex);
                goto producer_exit;
            }
            if (eng->producer_paused || !eng->producer_enabled) {
                /* Return semaphore token before pausing so buffer slot is not held while paused */
                pthread_mutex_unlock(&eng->ctrl_mutex);
                sem_post(&eng->empty_sem);
                if (wait_if_paused_or_disabled(eng, 1)) goto producer_exit;
                continue;
            }
            eng->producer_state = THREAD_RUNNING;
            snprintf(eng->producer_op, sizeof(eng->producer_op), "WAIT_EMPTY");
            eng->producer_wait_reason[0] = '\0';
            snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_wait(&empty_sem) [ACQUIRED]");
            pthread_mutex_unlock(&eng->ctrl_mutex);
            acquired_empty = 1;
        }

        snprintf(det, sizeof(det), "Reserved empty slot for %s via sem_wait(&empty_sem)", item_label);
        engine_emit_event(eng, "SEMAPHORE", "PRODUCER", "Producer acquired empty_sem", det,
                          "sem_wait(&empty_sem) decremented the empty-slot semaphore.");
        engine_emit_state(eng);

        /* 3. Acquire mutex */
        if (step_gate(eng, 1, "LOCK_MUTEX", "Producer calls pthread_mutex_lock(&buffer_mutex) to enter critical section.")) {
            sem_post(&eng->empty_sem);
            break;
        }

        if (pthread_mutex_trylock(&eng->buffer_mutex) != 0) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->producer_state = THREAD_BLOCKED;
            snprintf(eng->producer_op, sizeof(eng->producer_op), "LOCK_MUTEX");
            snprintf(eng->producer_wait_reason, sizeof(eng->producer_wait_reason),
                     "Waiting for buffer_mutex held by Consumer");
            pthread_mutex_unlock(&eng->ctrl_mutex);

            engine_emit_event(eng, "WAITING", "PRODUCER",
                              "Producer waiting for buffer_mutex",
                              "Mutex currently locked by Consumer",
                              "Producer blocked on pthread_mutex_lock(&buffer_mutex) to prevent race condition.");
            engine_emit_state(eng);

            pthread_mutex_lock(&eng->buffer_mutex);
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        if (eng->stop_requested) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }
        eng->mutex_locked = 1;
        snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "PRODUCER");
        eng->critical_section_active = 1;
        snprintf(eng->critical_section_detail, sizeof(eng->critical_section_detail),
                 "Inserting %s into slot %d", item_label, eng->in_index);
        eng->producer_state = THREAD_RUNNING;
        snprintf(eng->producer_op, sizeof(eng->producer_op), "LOCK_MUTEX");
        eng->producer_wait_reason[0] = '\0';
        int cs_delay = eng->cs_delay_ms;
        step_mode = eng->step_mode;
        pthread_mutex_unlock(&eng->ctrl_mutex);

        engine_emit_event(eng, "MUTEX", "PRODUCER", "Producer acquired buffer_mutex",
                          "Entered critical section exclusively",
                          "Producer locked buffer_mutex so Consumer cannot access the buffer concurrently.");
        engine_emit_state(eng);

        if (!step_mode && cs_delay > 0) {
            interruptible_wait_ms(eng, cs_delay / 2, 1);
        }

        /* 4. Insert into circular buffer */
        if (step_gate(eng, 1, "INSERT_BUFFER", "Producer writes the item at buffer[in] and advances in pointer.")) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->mutex_locked = 0;
            snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
            eng->critical_section_active = 0;
            eng->critical_section_detail[0] = '\0';
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }

        int slot = eng->in_index;
        eng->buffer[slot].occupied = 1;
        eng->buffer[slot].item_id = item_id;
        snprintf(eng->buffer[slot].label, sizeof(eng->buffer[slot].label), "%s", item_label);
        eng->buffer[slot].produced_at_ms = engine_now_ms();
        eng->in_index = (eng->in_index + 1) % eng->capacity;
        eng->buffer_count++;
        eng->total_produced++;

        pthread_mutex_lock(&eng->ctrl_mutex);
        sync_mirror_locked(eng);
        snprintf(eng->last_buffer_action, sizeof(eng->last_buffer_action), "INSERT");
        eng->last_buffer_slot = slot;
        snprintf(eng->last_buffer_item, sizeof(eng->last_buffer_item), "%s", item_label);
        eng->producer_state = THREAD_RUNNING;
        snprintf(eng->producer_op, sizeof(eng->producer_op), "INSERT_BUFFER");
        snprintf(eng->critical_section_detail, sizeof(eng->critical_section_detail),
                 "Inserted %s at slot %d (count=%d/%d)", item_label, slot, eng->buffer_count, eng->capacity);
        cs_delay = eng->cs_delay_ms;
        step_mode = eng->step_mode;
        pthread_mutex_unlock(&eng->ctrl_mutex);

        snprintf(msg, sizeof(msg), "Producer inserted %s at slot %d", item_label, slot);
        snprintf(det, sizeof(det), "in -> %d, buffer occupancy %d/%d",
                 eng->in_index, eng->buffer_count, eng->capacity);
        engine_emit_event(eng, "BUFFER", "PRODUCER", msg, det,
                          "Inside critical section, Producer stored the item at buffer[in] and wrapped in = (in + 1) % capacity.");
        engine_emit_state(eng);

        if (!step_mode && cs_delay > 0) {
            interruptible_wait_ms(eng, cs_delay - cs_delay / 2, 1);
        }

        /* 5. Unlock mutex */
        if (step_gate(eng, 1, "UNLOCK_MUTEX", "Producer calls pthread_mutex_unlock(&buffer_mutex) to leave critical section.")) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->mutex_locked = 0;
            snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
            eng->critical_section_active = 0;
            eng->critical_section_detail[0] = '\0';
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        eng->mutex_locked = 0;
        snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
        eng->critical_section_active = 0;
        eng->critical_section_detail[0] = '\0';
        eng->producer_state = THREAD_RUNNING;
        snprintf(eng->producer_op, sizeof(eng->producer_op), "UNLOCK_MUTEX");
        pthread_mutex_unlock(&eng->ctrl_mutex);

        pthread_mutex_unlock(&eng->buffer_mutex);

        engine_emit_event(eng, "MUTEX", "PRODUCER", "Producer released buffer_mutex",
                          "Exited critical section",
                          "Producer released buffer_mutex so Consumer can safely access the buffer.");
        engine_emit_state(eng);

        /* 6. Post full semaphore */
        if (step_gate(eng, 1, "POST_FULL", "Producer calls sem_post(&full_sem) to increment filled-slot count.")) {
            break;
        }

        sem_post(&eng->full_sem);
        pthread_mutex_lock(&eng->ctrl_mutex);
        snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_post(&full_sem)");
        eng->producer_state = THREAD_RUNNING;
        snprintf(eng->producer_op, sizeof(eng->producer_op), "POST_FULL");
        pthread_mutex_unlock(&eng->ctrl_mutex);

        engine_emit_event(eng, "SEMAPHORE", "PRODUCER", "Producer posted full_sem",
                          "Signaled filled slot via sem_post(&full_sem)",
                          "sem_post(&full_sem) incremented full_sem and wakes Consumer if it was waiting on an empty buffer.");
        engine_emit_state(eng);
    }

producer_exit:
    pthread_mutex_lock(&eng->ctrl_mutex);
    int was_stopped = eng->stop_requested;
    eng->producer_done = 1;
    eng->producer_state = was_stopped ? THREAD_IDLE : THREAD_COMPLETED;
    snprintf(eng->producer_op, sizeof(eng->producer_op), "%s", was_stopped ? "STOPPED" : "COMPLETED");
    eng->producer_wait_reason[0] = '\0';
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (!was_stopped) {
        /* Wake consumer if it is blocked on full_sem and buffer is empty */
        sem_post(&eng->full_sem);
        engine_emit_event(eng, "PRODUCER", "PRODUCER", "Producer finished production target",
                          "All configured items produced",
                          "Producer reached max_items and posted completion wakeup signal for Consumer.");
    }
    check_and_mark_sim_completed(eng);
    engine_emit_state(eng);
    return NULL;
}

static void *consumer_worker(void *arg) {
    SyncEngine *eng = (SyncEngine *)arg;
    engine_emit_event(eng, "INFO", "CONSUMER", "Consumer thread started",
                      "POSIX pthread_create initialized Consumer worker", NULL);

    while (1) {
        if (wait_if_paused_or_disabled(eng, 0)) break;

        pthread_mutex_lock(&eng->ctrl_mutex);
        int done_and_empty = (eng->producer_done && eng->mirror_count == 0);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        if (done_and_empty) break;

        /* 1. Wait on full semaphore */
        int acquired_full = 0;
        while (!acquired_full) {
            if (step_gate(eng, 0, "WAIT_FULL", "Consumer calls sem_wait(&full_sem) to wait for an available item.")) {
                goto consumer_exit;
            }

            if (sem_trywait(&eng->full_sem) != 0) {
                pthread_mutex_lock(&eng->ctrl_mutex);
                if (eng->producer_done && eng->mirror_count == 0) {
                    pthread_mutex_unlock(&eng->ctrl_mutex);
                    goto consumer_exit;
                }
                eng->consumer_state = THREAD_BLOCKED;
                snprintf(eng->consumer_op, sizeof(eng->consumer_op), "WAIT_FULL");
                snprintf(eng->consumer_wait_reason, sizeof(eng->consumer_wait_reason),
                         "Buffer is empty (full_sem == 0); blocked until Producer inserts an item");
                snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_wait(&full_sem) [BLOCKED]");
                pthread_mutex_unlock(&eng->ctrl_mutex);

                engine_emit_event(eng, "WAITING", "CONSUMER",
                                  "Consumer blocked: buffer is empty",
                                  "sem_wait(&full_sem) waiting for Producer to call sem_post(&full_sem)",
                                  "Consumer attempted sem_wait(&full_sem) while buffer was empty, so OS put Consumer to sleep.");
                engine_emit_state(eng);

                sem_wait(&eng->full_sem);
            }

            pthread_mutex_lock(&eng->ctrl_mutex);
            if (eng->stop_requested) {
                pthread_mutex_unlock(&eng->ctrl_mutex);
                goto consumer_exit;
            }
            if (eng->producer_done && eng->mirror_count == 0) {
                pthread_mutex_unlock(&eng->ctrl_mutex);
                goto consumer_exit;
            }
            if (eng->consumer_paused || !eng->consumer_enabled) {
                pthread_mutex_unlock(&eng->ctrl_mutex);
                sem_post(&eng->full_sem);
                if (wait_if_paused_or_disabled(eng, 0)) goto consumer_exit;
                continue;
            }
            eng->consumer_state = THREAD_RUNNING;
            snprintf(eng->consumer_op, sizeof(eng->consumer_op), "WAIT_FULL");
            eng->consumer_wait_reason[0] = '\0';
            snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_wait(&full_sem) [ACQUIRED]");
            pthread_mutex_unlock(&eng->ctrl_mutex);
            acquired_full = 1;
        }

        engine_emit_event(eng, "SEMAPHORE", "CONSUMER", "Consumer acquired full_sem",
                          "Claimed filled slot via sem_wait(&full_sem)",
                          "sem_wait(&full_sem) decremented the full-slot semaphore.");
        engine_emit_state(eng);

        /* 2. Acquire mutex */
        if (step_gate(eng, 0, "LOCK_MUTEX", "Consumer calls pthread_mutex_lock(&buffer_mutex) to enter critical section.")) {
            sem_post(&eng->full_sem);
            break;
        }

        if (pthread_mutex_trylock(&eng->buffer_mutex) != 0) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->consumer_state = THREAD_BLOCKED;
            snprintf(eng->consumer_op, sizeof(eng->consumer_op), "LOCK_MUTEX");
            snprintf(eng->consumer_wait_reason, sizeof(eng->consumer_wait_reason),
                     "Waiting for buffer_mutex held by Producer");
            pthread_mutex_unlock(&eng->ctrl_mutex);

            engine_emit_event(eng, "WAITING", "CONSUMER",
                              "Consumer waiting for buffer_mutex",
                              "Mutex currently locked by Producer",
                              "Consumer blocked on pthread_mutex_lock(&buffer_mutex) to prevent race condition.");
            engine_emit_state(eng);

            pthread_mutex_lock(&eng->buffer_mutex);
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        if (eng->stop_requested) {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }
        eng->mutex_locked = 1;
        snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "CONSUMER");
        eng->critical_section_active = 1;
        snprintf(eng->critical_section_detail, sizeof(eng->critical_section_detail),
                 "Removing item from slot %d", eng->out_index);
        eng->consumer_state = THREAD_RUNNING;
        snprintf(eng->consumer_op, sizeof(eng->consumer_op), "LOCK_MUTEX");
        eng->consumer_wait_reason[0] = '\0';
        int cs_delay = eng->cs_delay_ms;
        int step_mode = eng->step_mode;
        pthread_mutex_unlock(&eng->ctrl_mutex);

        engine_emit_event(eng, "MUTEX", "CONSUMER", "Consumer acquired buffer_mutex",
                          "Entered critical section exclusively",
                          "Consumer locked buffer_mutex so Producer cannot modify the buffer concurrently.");
        engine_emit_state(eng);

        if (!step_mode && cs_delay > 0) {
            interruptible_wait_ms(eng, cs_delay / 2, 0);
        }

        /* 3. Remove from circular buffer */
        if (step_gate(eng, 0, "REMOVE_BUFFER", "Consumer reads item from buffer[out] and advances out pointer.")) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->mutex_locked = 0;
            snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
            eng->critical_section_active = 0;
            eng->critical_section_detail[0] = '\0';
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }

        if (eng->buffer_count <= 0) {
            /* Completion sentinel wakeup when buffer already drained */
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->mutex_locked = 0;
            snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
            eng->critical_section_active = 0;
            eng->critical_section_detail[0] = '\0';
            int prod_done = eng->producer_done;
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            if (prod_done) break;
            continue;
        }

        int slot = eng->out_index;
        int item_id = eng->buffer[slot].item_id;
        char item_label[32];
        snprintf(item_label, sizeof(item_label), "%s", eng->buffer[slot].label);

        eng->buffer[slot].occupied = 0;
        eng->buffer[slot].item_id = 0;
        eng->buffer[slot].label[0] = '\0';
        eng->buffer[slot].produced_at_ms = 0;
        eng->out_index = (eng->out_index + 1) % eng->capacity;
        eng->buffer_count--;
        eng->total_consumed++;

        pthread_mutex_lock(&eng->ctrl_mutex);
        sync_mirror_locked(eng);
        snprintf(eng->last_buffer_action, sizeof(eng->last_buffer_action), "REMOVE");
        eng->last_buffer_slot = slot;
        snprintf(eng->last_buffer_item, sizeof(eng->last_buffer_item), "%s", item_label);
        eng->consumer_last_item_id = item_id;
        eng->consumer_state = THREAD_RUNNING;
        snprintf(eng->consumer_op, sizeof(eng->consumer_op), "REMOVE_BUFFER");
        snprintf(eng->critical_section_detail, sizeof(eng->critical_section_detail),
                 "Removed %s from slot %d (count=%d/%d)", item_label, slot, eng->buffer_count, eng->capacity);
        cs_delay = eng->cs_delay_ms;
        step_mode = eng->step_mode;
        pthread_mutex_unlock(&eng->ctrl_mutex);

        char msg[96], det[128];
        snprintf(msg, sizeof(msg), "Consumer removed %s from slot %d", item_label, slot);
        snprintf(det, sizeof(det), "out -> %d, buffer occupancy %d/%d",
                 eng->out_index, eng->buffer_count, eng->capacity);
        engine_emit_event(eng, "BUFFER", "CONSUMER", msg, det,
                          "Inside critical section, Consumer removed the item from buffer[out] and wrapped out = (out + 1) % capacity.");
        engine_emit_state(eng);

        if (!step_mode && cs_delay > 0) {
            interruptible_wait_ms(eng, cs_delay - cs_delay / 2, 0);
        }

        /* 4. Unlock mutex */
        if (step_gate(eng, 0, "UNLOCK_MUTEX", "Consumer calls pthread_mutex_unlock(&buffer_mutex) to leave critical section.")) {
            pthread_mutex_lock(&eng->ctrl_mutex);
            eng->mutex_locked = 0;
            snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
            eng->critical_section_active = 0;
            eng->critical_section_detail[0] = '\0';
            pthread_mutex_unlock(&eng->ctrl_mutex);
            pthread_mutex_unlock(&eng->buffer_mutex);
            break;
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        eng->mutex_locked = 0;
        snprintf(eng->mutex_owner, sizeof(eng->mutex_owner), "NONE");
        eng->critical_section_active = 0;
        eng->critical_section_detail[0] = '\0';
        eng->consumer_state = THREAD_RUNNING;
        snprintf(eng->consumer_op, sizeof(eng->consumer_op), "UNLOCK_MUTEX");
        pthread_mutex_unlock(&eng->ctrl_mutex);

        pthread_mutex_unlock(&eng->buffer_mutex);

        engine_emit_event(eng, "MUTEX", "CONSUMER", "Consumer released buffer_mutex",
                          "Exited critical section",
                          "Consumer released buffer_mutex so Producer can safely access the buffer.");
        engine_emit_state(eng);

        /* 5. Post empty semaphore */
        if (step_gate(eng, 0, "POST_EMPTY", "Consumer calls sem_post(&empty_sem) to increment available-slot count.")) {
            break;
        }

        sem_post(&eng->empty_sem);
        pthread_mutex_lock(&eng->ctrl_mutex);
        snprintf(eng->last_sem_op, sizeof(eng->last_sem_op), "sem_post(&empty_sem)");
        eng->consumer_state = THREAD_RUNNING;
        snprintf(eng->consumer_op, sizeof(eng->consumer_op), "POST_EMPTY");
        pthread_mutex_unlock(&eng->ctrl_mutex);

        engine_emit_event(eng, "SEMAPHORE", "CONSUMER", "Consumer posted empty_sem",
                          "Empty slot released via sem_post(&empty_sem)",
                          "sem_post(&empty_sem) incremented empty_sem and wakes Producer if it was waiting on a full buffer.");
        engine_emit_state(eng);

        /* 6. Consume item */
        if (step_gate(eng, 0, "CONSUME_ITEM", "Consumer processes the removed item outside the critical section.")) {
            break;
        }

        pthread_mutex_lock(&eng->ctrl_mutex);
        int delay_ms = eng->consumer_delay_ms;
        step_mode = eng->step_mode;
        eng->consumer_state = THREAD_RUNNING;
        snprintf(eng->consumer_op, sizeof(eng->consumer_op), "CONSUME_ITEM");
        pthread_mutex_unlock(&eng->ctrl_mutex);

        snprintf(msg, sizeof(msg), "Consumer consumed %s", item_label);
        snprintf(det, sizeof(det), "Processed item #%d outside critical section", item_id);
        engine_emit_event(eng, "CONSUMER", "CONSUMER", msg, det,
                          "Consumer finished processing the removed item outside the critical section.");
        engine_emit_state(eng);

        if (!step_mode && delay_ms > 0) {
            interruptible_wait_ms(eng, delay_ms, 0);
        }
    }

consumer_exit:
    pthread_mutex_lock(&eng->ctrl_mutex);
    int was_stopped = eng->stop_requested;
    eng->consumer_state = was_stopped ? THREAD_IDLE : THREAD_COMPLETED;
    snprintf(eng->consumer_op, sizeof(eng->consumer_op), "%s", was_stopped ? "STOPPED" : "COMPLETED");
    eng->consumer_wait_reason[0] = '\0';
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (!was_stopped) {
        engine_emit_event(eng, "CONSUMER", "CONSUMER", "Consumer finished all items",
                          "Buffer drained and Producer completed",
                          "Consumer observed an empty buffer with Producer completed and exited cleanly.");
    }
    check_and_mark_sim_completed(eng);
    engine_emit_state(eng);
    return NULL;
}

void engine_start(SyncEngine *eng) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    int active = eng->producer_thread_active || eng->consumer_thread_active;
    SimStatus status = eng->sim_status;
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (active && (status == SIM_RUNNING || status == SIM_STEP || status == SIM_PAUSED)) {
        if (status == SIM_PAUSED) {
            engine_resume(eng);
            return;
        }
        /* Check if threads actually completed already */
        pthread_mutex_lock(&eng->ctrl_mutex);
        int both_done = (eng->producer_state == THREAD_COMPLETED && eng->consumer_state == THREAD_COMPLETED);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        if (!both_done) {
            engine_emit_event(eng, "INFO", "SYSTEM", "Simulation is already running", "", NULL);
            engine_emit_state(eng);
            return;
        }
    }

    stop_and_join_threads(eng);

    pthread_mutex_lock(&eng->ctrl_mutex);
    if (eng->sim_status == SIM_COMPLETED || eng->sim_status == SIM_STOPPED) {
        reset_buffer_and_sems_internal(eng);
    }
    eng->stop_requested = 0;
    eng->producer_done = 0;
    eng->producer_paused = 0;
    eng->consumer_paused = 0;
    eng->sim_status = eng->step_mode ? SIM_STEP : SIM_RUNNING;
    eng->producer_state = eng->producer_enabled ? THREAD_CREATED : THREAD_DISABLED;
    eng->consumer_state = eng->consumer_enabled ? THREAD_CREATED : THREAD_DISABLED;
    snprintf(eng->producer_op, sizeof(eng->producer_op), "%s", eng->producer_enabled ? "CREATED" : "DISABLED");
    snprintf(eng->consumer_op, sizeof(eng->consumer_op), "%s", eng->consumer_enabled ? "CREATED" : "DISABLED");

    int rc1 = pthread_create(&eng->producer_thread, NULL, producer_worker, eng);
    if (rc1 == 0) eng->producer_thread_active = 1;
    int rc2 = pthread_create(&eng->consumer_thread, NULL, consumer_worker, eng);
    if (rc2 == 0) eng->consumer_thread_active = 1;
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (rc1 != 0 || rc2 != 0) {
        engine_emit_event(eng, "ERROR", "SYSTEM", "Failed to create worker threads",
                          "pthread_create returned an error", NULL);
        stop_and_join_threads(eng);
    } else {
        engine_emit_event(eng, "INFO", "SYSTEM", "Simulation started",
                          eng->step_mode ? "Started in Step-by-Step mode" : "Started in continuous concurrent mode",
                          NULL);
    }
    engine_emit_state(eng);
}

void engine_pause(SyncEngine *eng) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    if (!eng->producer_thread_active && !eng->consumer_thread_active) {
        pthread_mutex_unlock(&eng->ctrl_mutex);
        engine_emit_event(eng, "INFO", "SYSTEM", "Cannot pause: simulation is not running", "", NULL);
        return;
    }
    eng->producer_paused = 1;
    eng->consumer_paused = 1;
    if (eng->sim_status != SIM_COMPLETED && eng->sim_status != SIM_IDLE) {
        eng->sim_status = SIM_PAUSED;
    }
    pthread_cond_broadcast(&eng->ctrl_cond);
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    engine_emit_event(eng, "INFO", "SYSTEM", "Simulation paused",
                      "Both Producer and Consumer pause flags set", NULL);
    engine_emit_state(eng);
}

void engine_resume(SyncEngine *eng) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    if (!eng->producer_thread_active && !eng->consumer_thread_active) {
        pthread_mutex_unlock(&eng->ctrl_mutex);
        engine_start(eng);
        return;
    }
    eng->producer_paused = 0;
    eng->consumer_paused = 0;
    if (eng->sim_status == SIM_PAUSED) {
        eng->sim_status = eng->step_mode ? SIM_STEP : SIM_RUNNING;
    }
    pthread_cond_broadcast(&eng->ctrl_cond);
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    engine_emit_event(eng, "INFO", "SYSTEM", "Simulation resumed",
                      "Worker threads signaled via pthread_cond_broadcast", NULL);
    engine_emit_state(eng);
}

void engine_reset(SyncEngine *eng) {
    stop_and_join_threads(eng);

    pthread_mutex_lock(&eng->ctrl_mutex);
    reset_buffer_and_sems_internal(eng);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    engine_emit_event(eng, "INFO", "SYSTEM", "Simulation reset",
                      "Circular buffer cleared and semaphores reinitialized", NULL);
    engine_emit_state(eng);
}

void engine_shutdown(SyncEngine *eng) {
    stop_and_join_threads(eng);
    pthread_mutex_lock(&eng->ctrl_mutex);
    eng->shutdown_requested = 1;
    eng->sim_status = SIM_STOPPED;
    pthread_mutex_unlock(&eng->ctrl_mutex);

    engine_emit_event(eng, "INFO", "SYSTEM", "C synchronization engine shutting down",
                      "All threads joined and primitives ready for cleanup", NULL);
    engine_emit_state(eng);
}

void engine_set_step_mode(SyncEngine *eng, int enabled) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    eng->step_mode = enabled ? 1 : 0;
    if (!eng->step_mode) {
        eng->step_permit_prod = 0;
        eng->step_permit_cons = 0;
        if (eng->sim_status == SIM_STEP) {
            eng->sim_status = (eng->producer_paused && eng->consumer_paused) ? SIM_PAUSED : SIM_RUNNING;
        }
    } else {
        if (eng->sim_status == SIM_RUNNING) {
            eng->sim_status = SIM_STEP;
        }
    }
    pthread_cond_broadcast(&eng->ctrl_cond);
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);

    engine_emit_event(eng, "STEP", "SYSTEM",
                      enabled ? "Step-by-Step mode enabled" : "Step-by-Step mode disabled",
                      enabled ? "Threads will pause at each synchronization operation gate"
                              : "Threads resumed continuous execution",
                      NULL);
    engine_emit_state(eng);
}

void engine_step(SyncEngine *eng, const char *target) {
    pthread_mutex_lock(&eng->ctrl_mutex);
    if (!eng->step_mode) {
        eng->step_mode = 1;
    }
    int active = eng->producer_thread_active || eng->consumer_thread_active;
    int both_done = (eng->producer_state == THREAD_COMPLETED && eng->consumer_state == THREAD_COMPLETED);
    SimStatus st = eng->sim_status;
    pthread_mutex_unlock(&eng->ctrl_mutex);

    if (!active || st == SIM_IDLE || st == SIM_COMPLETED || st == SIM_STOPPED || both_done) {
        engine_start(eng);
        /* Yield briefly so worker threads reach their initial step gate */
#ifdef _WIN32
        Sleep(20);
#else
        usleep(20000);
#endif
    }

    pthread_mutex_lock(&eng->ctrl_mutex);
    eng->sim_status = SIM_STEP;
    eng->producer_paused = 0;
    eng->consumer_paused = 0;

    int prod_can = (eng->producer_enabled &&
                    eng->producer_state != THREAD_BLOCKED &&
                    eng->producer_state != THREAD_COMPLETED &&
                    eng->producer_state != THREAD_DISABLED);
    int cons_can = (eng->consumer_enabled &&
                    eng->consumer_state != THREAD_BLOCKED &&
                    eng->consumer_state != THREAD_COMPLETED &&
                    eng->consumer_state != THREAD_DISABLED);

    int choose_prod = 0;
    int choose_cons = 0;

    if (target && strcmp(target, "producer") == 0) {
        if (prod_can) {
            choose_prod = 1;
        } else {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            engine_emit_event(eng, "WAITING", "PRODUCER",
                              "Cannot step Producer right now",
                              "Producer is currently blocked, disabled, or completed",
                              "Try stepping Consumer to free a buffer slot or release the mutex.");
            return;
        }
    } else if (target && strcmp(target, "consumer") == 0) {
        if (cons_can) {
            choose_cons = 1;
        } else {
            pthread_mutex_unlock(&eng->ctrl_mutex);
            engine_emit_event(eng, "WAITING", "CONSUMER",
                              "Cannot step Consumer right now",
                              "Consumer is currently blocked, disabled, or completed",
                              "Try stepping Producer to insert an item or release the mutex.");
            return;
        }
    } else {
        /* Auto selection: prioritize mutex owner first, then unblocked runnable thread */
        if (strcmp(eng->mutex_owner, "PRODUCER") == 0 && prod_can) {
            choose_prod = 1;
        } else if (strcmp(eng->mutex_owner, "CONSUMER") == 0 && cons_can) {
            choose_cons = 1;
        } else if (prod_can && cons_can) {
            if (eng->last_stepped_actor == 1) choose_cons = 1;
            else choose_prod = 1;
        } else if (prod_can) {
            choose_prod = 1;
        } else if (cons_can) {
            choose_cons = 1;
        }
    }

    if (choose_prod) {
        eng->step_permit_prod++;
        eng->last_stepped_actor = 1;
    } else if (choose_cons) {
        eng->step_permit_cons++;
        eng->last_stepped_actor = 2;
    } else {
        pthread_mutex_unlock(&eng->ctrl_mutex);
        engine_emit_event(eng, "INFO", "SYSTEM", "No runnable thread available to step",
                          "Both threads are completed, disabled, or blocked", NULL);
        return;
    }

    pthread_cond_broadcast(&eng->ctrl_cond);
    pthread_cond_broadcast(&eng->step_cond);
    pthread_mutex_unlock(&eng->ctrl_mutex);
}

/* ---- Race Condition Educational Experiment ---- */

typedef struct {
    volatile long long *counter;
    pthread_mutex_t *mutex;
    int use_mutex;
    int iterations;
} RaceWorkerArgs;

static void *race_worker_fn(void *arg) {
    RaceWorkerArgs *w = (RaceWorkerArgs *)arg;
    for (int i = 0; i < w->iterations; i++) {
        if (w->use_mutex) {
            pthread_mutex_lock(w->mutex);
            long long tmp = *w->counter;
            *w->counter = tmp + 1;
            pthread_mutex_unlock(w->mutex);
        } else {
            /* Deliberate non-atomic read-modify-write without mutex on a private demo variable */
            long long tmp = *w->counter;
            if ((i & 0x1F) == 0) {
                sched_yield();
            }
            *w->counter = tmp + 1;
        }
    }
    return NULL;
}

void engine_run_race_demo(SyncEngine *eng, int use_mutex, int num_threads, int iterations) {
    if (num_threads < 2) num_threads = 2;
    if (num_threads > 8) num_threads = 8;
    if (iterations < 1000) iterations = 1000;
    if (iterations > 500000) iterations = 500000;

    volatile long long shared_counter = 0;
    pthread_t threads[8];
    RaceWorkerArgs args[8];

    long long t0 = engine_now_ms();
    for (int i = 0; i < num_threads; i++) {
        args[i].counter = &shared_counter;
        args[i].mutex = &eng->race_mutex;
        args[i].use_mutex = use_mutex;
        args[i].iterations = iterations;
        pthread_create(&threads[i], NULL, race_worker_fn, &args[i]);
    }
    for (int i = 0; i < num_threads; i++) {
        pthread_join(threads[i], NULL);
    }
    long long t1 = engine_now_ms();

    long long expected = (long long)num_threads * (long long)iterations;
    long long actual = shared_counter;
    long long lost = expected - actual;
    long long duration = t1 - t0;

    const char *explanation = use_mutex
        ? "With pthread_mutex_lock/unlock protecting the read-modify-write critical section, no thread can interleave mid-update. Actual equals Expected with 0 lost updates."
        : "Without a mutex, multiple pthreads read the same counter value before either writes back (read-modify-write race condition), causing lost updates where Actual < Expected.";

    pthread_mutex_lock(&eng->emit_mutex);
    printf("{\"type\":\"RACE_DEMO_RESULT\",\"timestamp_ms\":%lld,\"use_mutex\":%s,"
           "\"threads\":%d,\"iterations_per_thread\":%d,\"expected\":%lld,\"actual\":%lld,"
           "\"lost_updates\":%lld,\"duration_ms\":%lld,\"explanation\":",
           t1, use_mutex ? "true" : "false", num_threads, iterations,
           expected, actual, lost, duration);
    write_json_escaped(stdout, explanation);
    printf("}\n");
    fflush(stdout);
    pthread_mutex_unlock(&eng->emit_mutex);

    char msg[128], det[160];
    snprintf(msg, sizeof(msg), "Race Demo (%s): expected %lld, actual %lld (lost %lld)",
             use_mutex ? "Mutex Protected" : "Unsynchronized", expected, actual, lost);
    snprintf(det, sizeof(det), "%d threads x %d increments in %lld ms",
             num_threads, iterations, duration);
    engine_emit_event(eng, use_mutex ? "MUTEX" : "ERROR", "SYSTEM", msg, det, explanation);
}

/* ---- Minimal safe JSON field extractors ---- */

static const char *find_json_key(const char *json, const char *key) {
    char pattern[64];
    snprintf(pattern, sizeof(pattern), "\"%s\"", key);
    const char *p = json;
    while ((p = strstr(p, pattern)) != NULL) {
        const char *after = p + strlen(pattern);
        while (*after && isspace((unsigned char)*after)) after++;
        if (*after == ':') {
            after++;
            while (*after && isspace((unsigned char)*after)) after++;
            return after;
        }
        p += strlen(pattern);
    }
    return NULL;
}

static int json_get_string(const char *json, const char *key, char *out, size_t out_sz) {
    const char *val = find_json_key(json, key);
    if (!val || *val != '"') return 0;
    val++;
    size_t i = 0;
    while (*val && *val != '"' && i + 1 < out_sz) {
        if (*val == '\\' && *(val + 1)) val++;
        out[i++] = *val++;
    }
    out[i] = '\0';
    return 1;
}

static int json_get_int(const char *json, const char *key, int *out) {
    const char *val = find_json_key(json, key);
    if (!val) return 0;
    if (!isdigit((unsigned char)*val) && *val != '-') return 0;
    *out = (int)strtol(val, NULL, 10);
    return 1;
}

static int json_get_bool(const char *json, const char *key, int *out) {
    const char *val = find_json_key(json, key);
    if (!val) return 0;
    if (strncmp(val, "true", 4) == 0) {
        *out = 1;
        return 1;
    }
    if (strncmp(val, "false", 5) == 0) {
        *out = 0;
        return 1;
    }
    return 0;
}

static void handle_actor_control(SyncEngine *eng, int is_producer, const char *action) {
    const char *actor_name = is_producer ? "PRODUCER" : "CONSUMER";
    const char *cat = actor_name;

    if (strcmp(action, "start") == 0) {
        pthread_mutex_lock(&eng->ctrl_mutex);
        int active = eng->producer_thread_active || eng->consumer_thread_active;
        if (is_producer) {
            eng->producer_enabled = 1;
            eng->producer_paused = 0;
        } else {
            eng->consumer_enabled = 1;
            eng->consumer_paused = 0;
        }
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        if (!active) {
            engine_start(eng);
            return;
        }
    } else if (strcmp(action, "pause") == 0) {
        pthread_mutex_lock(&eng->ctrl_mutex);
        if (is_producer) eng->producer_paused = 1;
        else eng->consumer_paused = 1;
        if (eng->producer_paused && eng->consumer_paused && eng->sim_status == SIM_RUNNING) {
            eng->sim_status = SIM_PAUSED;
        }
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        char m[64];
        snprintf(m, sizeof(m), "%s paused", is_producer ? "Producer" : "Consumer");
        engine_emit_event(eng, cat, actor_name, m, "Thread paused independently", NULL);
    } else if (strcmp(action, "resume") == 0) {
        pthread_mutex_lock(&eng->ctrl_mutex);
        if (is_producer) eng->producer_paused = 0;
        else eng->consumer_paused = 0;
        if (eng->sim_status == SIM_PAUSED && (!eng->producer_paused || !eng->consumer_paused)) {
            eng->sim_status = eng->step_mode ? SIM_STEP : SIM_RUNNING;
        }
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        char m[64];
        snprintf(m, sizeof(m), "%s resumed", is_producer ? "Producer" : "Consumer");
        engine_emit_event(eng, cat, actor_name, m, "Thread resumed independently", NULL);
    } else if (strcmp(action, "enable") == 0) {
        pthread_mutex_lock(&eng->ctrl_mutex);
        if (is_producer) {
            eng->producer_enabled = 1;
            if (!eng->producer_thread_active) eng->producer_state = THREAD_IDLE;
        } else {
            eng->consumer_enabled = 1;
            if (!eng->consumer_thread_active) eng->consumer_state = THREAD_IDLE;
        }
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        char m[64];
        snprintf(m, sizeof(m), "%s enabled", is_producer ? "Producer" : "Consumer");
        engine_emit_event(eng, cat, actor_name, m, "Worker enabled", NULL);
    } else if (strcmp(action, "disable") == 0) {
        pthread_mutex_lock(&eng->ctrl_mutex);
        if (is_producer) {
            eng->producer_enabled = 0;
            if (!eng->producer_thread_active) {
                eng->producer_state = THREAD_DISABLED;
                snprintf(eng->producer_op, sizeof(eng->producer_op), "DISABLED");
            }
        } else {
            eng->consumer_enabled = 0;
            if (!eng->consumer_thread_active) {
                eng->consumer_state = THREAD_DISABLED;
                snprintf(eng->consumer_op, sizeof(eng->consumer_op), "DISABLED");
            }
        }
        pthread_cond_broadcast(&eng->ctrl_cond);
        pthread_mutex_unlock(&eng->ctrl_mutex);
        char m[64];
        snprintf(m, sizeof(m), "%s disabled", is_producer ? "Producer" : "Consumer");
        engine_emit_event(eng, cat, actor_name, m, "Worker disabled", NULL);
    } else {
        engine_emit_event(eng, "ERROR", "SYSTEM", "Unknown actor action", action, NULL);
        return;
    }

    engine_emit_state(eng);
}

void engine_handle_command_json(SyncEngine *eng, const char *line) {
    char cmd[64];
    if (!json_get_string(line, "cmd", cmd, sizeof(cmd))) {
        engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid command payload",
                          "Missing \"cmd\" JSON field", NULL);
        return;
    }

    if (strcmp(cmd, "START") == 0) {
        engine_start(eng);
    } else if (strcmp(cmd, "PAUSE") == 0) {
        engine_pause(eng);
    } else if (strcmp(cmd, "RESUME") == 0) {
        engine_resume(eng);
    } else if (strcmp(cmd, "RESET") == 0) {
        engine_reset(eng);
    } else if (strcmp(cmd, "SHUTDOWN") == 0) {
        engine_shutdown(eng);
    } else if (strcmp(cmd, "GET_STATE") == 0) {
        engine_emit_state(eng);
    } else if (strcmp(cmd, "SET_STEP_MODE") == 0) {
        int enabled = 0;
        if (json_get_bool(line, "enabled", &enabled)) {
            engine_set_step_mode(eng, enabled);
        } else {
            engine_emit_event(eng, "ERROR", "SYSTEM", "SET_STEP_MODE missing boolean enabled", "", NULL);
        }
    } else if (strcmp(cmd, "STEP") == 0) {
        char target[32] = "auto";
        json_get_string(line, "target", target, sizeof(target));
        engine_step(eng, target);
    } else if (strcmp(cmd, "PRODUCER_CONTROL") == 0) {
        char action[32] = "";
        if (json_get_string(line, "action", action, sizeof(action))) {
            handle_actor_control(eng, 1, action);
        }
    } else if (strcmp(cmd, "CONSUMER_CONTROL") == 0) {
        char action[32] = "";
        if (json_get_string(line, "action", action, sizeof(action))) {
            handle_actor_control(eng, 0, action);
        }
    } else if (strcmp(cmd, "SET_CONFIG") == 0) {
        int val = 0;
        int changed = 0;
        if (json_get_int(line, "capacity", &val)) {
            if (val < MIN_CAPACITY || val > MAX_CAPACITY) {
                engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid buffer capacity",
                                  "Capacity must be between 3 and 10", NULL);
            } else {
                pthread_mutex_lock(&eng->ctrl_mutex);
                int safe_to_resize = (eng->sim_status == SIM_IDLE ||
                                      eng->sim_status == SIM_STOPPED ||
                                      eng->sim_status == SIM_COMPLETED) &&
                                     (eng->mirror_count == 0);
                if (!safe_to_resize) {
                    pthread_mutex_unlock(&eng->ctrl_mutex);
                    engine_emit_event(eng, "ERROR", "SYSTEM",
                                      "Cannot resize buffer while simulation is active or buffer non-empty",
                                      "Reset or stop simulation with an empty buffer before changing capacity", NULL);
                } else {
                    pthread_mutex_unlock(&eng->ctrl_mutex);
                    stop_and_join_threads(eng);
                    pthread_mutex_lock(&eng->ctrl_mutex);
                    eng->capacity = val;
                    reset_buffer_and_sems_internal(eng);
                    pthread_mutex_unlock(&eng->ctrl_mutex);
                    changed = 1;
                    char msg[64];
                    snprintf(msg, sizeof(msg), "Buffer capacity updated to %d", val);
                    engine_emit_event(eng, "INFO", "SYSTEM", msg,
                                      "Semaphores reinitialized (empty=capacity, full=0)", NULL);
                }
            }
        }
        if (json_get_int(line, "max_items", &val)) {
            if (val < 0 || val > 500) {
                engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid max_items",
                                  "max_items must be 0 (unlimited) to 500", NULL);
            } else {
                pthread_mutex_lock(&eng->ctrl_mutex);
                eng->max_items = val;
                pthread_mutex_unlock(&eng->ctrl_mutex);
                changed = 1;
            }
        }
        if (json_get_int(line, "producer_delay_ms", &val)) {
            if (val < 0 || val > 10000) {
                engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid producer_delay_ms",
                                  "Delay must be 0 to 10000 ms", NULL);
            } else {
                pthread_mutex_lock(&eng->ctrl_mutex);
                eng->producer_delay_ms = val;
                pthread_cond_broadcast(&eng->ctrl_cond);
                pthread_mutex_unlock(&eng->ctrl_mutex);
                changed = 1;
            }
        }
        if (json_get_int(line, "consumer_delay_ms", &val)) {
            if (val < 0 || val > 10000) {
                engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid consumer_delay_ms",
                                  "Delay must be 0 to 10000 ms", NULL);
            } else {
                pthread_mutex_lock(&eng->ctrl_mutex);
                eng->consumer_delay_ms = val;
                pthread_cond_broadcast(&eng->ctrl_cond);
                pthread_mutex_unlock(&eng->ctrl_mutex);
                changed = 1;
            }
        }
        if (json_get_int(line, "cs_delay_ms", &val)) {
            if (val < 0 || val > 2000) {
                engine_emit_event(eng, "ERROR", "SYSTEM", "Invalid cs_delay_ms",
                                  "Critical section delay must be 0 to 2000 ms", NULL);
            } else {
                pthread_mutex_lock(&eng->ctrl_mutex);
                eng->cs_delay_ms = val;
                pthread_cond_broadcast(&eng->ctrl_cond);
                pthread_mutex_unlock(&eng->ctrl_mutex);
                changed = 1;
            }
        }
        if (changed) {
            engine_emit_state(eng);
        }
    } else if (strcmp(cmd, "RUN_RACE_DEMO") == 0) {
        int use_mutex = 0;
        int threads = 2;
        int iterations = 50000;
        json_get_bool(line, "use_mutex", &use_mutex);
        json_get_int(line, "threads", &threads);
        json_get_int(line, "iterations", &iterations);
        engine_run_race_demo(eng, use_mutex, threads, iterations);
    } else {
        engine_emit_event(eng, "ERROR", "SYSTEM", "Unsupported command", cmd, NULL);
    }
}
