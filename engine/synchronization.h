#ifndef SYNCHRONIZATION_H
#define SYNCHRONIZATION_H

#include <pthread.h>
#include <semaphore.h>

#define MIN_CAPACITY 3
#define MAX_CAPACITY 10
#define DEFAULT_CAPACITY 5
#define DEFAULT_MAX_ITEMS 12
#define DEFAULT_PRODUCER_DELAY_MS 900
#define DEFAULT_CONSUMER_DELAY_MS 1200
#define DEFAULT_CS_DELAY_MS 120

typedef enum {
    SIM_IDLE = 0,
    SIM_RUNNING,
    SIM_PAUSED,
    SIM_STEP,
    SIM_COMPLETED,
    SIM_STOPPED
} SimStatus;

typedef enum {
    THREAD_IDLE = 0,
    THREAD_CREATED,
    THREAD_RUNNING,
    THREAD_WAITING,
    THREAD_BLOCKED,
    THREAD_PAUSED,
    THREAD_COMPLETED,
    THREAD_DISABLED
} ThreadState;

typedef struct {
    int occupied;
    int item_id;
    char label[32];
    long long produced_at_ms;
} BufferSlot;

typedef struct {
    /* Shared circular buffer protected by buffer_mutex */
    BufferSlot buffer[MAX_CAPACITY];
    int capacity;
    int in_index;
    int out_index;
    int buffer_count;
    int total_produced;
    int total_consumed;
    int next_item_id;
    int max_items; /* 0 = unlimited */

    /* Real POSIX synchronization primitives */
    pthread_mutex_t buffer_mutex;
    sem_t empty_sem;
    sem_t full_sem;
    int sem_initialized;

    /* Control & coordination primitives */
    pthread_mutex_t ctrl_mutex;
    pthread_cond_t ctrl_cond;
    pthread_cond_t step_cond;
    pthread_mutex_t emit_mutex;

    /* Worker threads */
    pthread_t producer_thread;
    pthread_t consumer_thread;
    int producer_thread_active;
    int consumer_thread_active;

    /* Lifecycle and control flags (protected by ctrl_mutex) */
    int stop_requested;
    int shutdown_requested;
    int producer_done;
    int step_mode;
    int step_permit_prod;
    int step_permit_cons;
    int last_stepped_actor; /* 1 = producer, 2 = consumer */

    int producer_paused;
    int consumer_paused;
    int producer_enabled;
    int consumer_enabled;

    int producer_delay_ms;
    int consumer_delay_ms;
    int cs_delay_ms;

    SimStatus sim_status;
    ThreadState producer_state;
    ThreadState consumer_state;
    char producer_op[64];
    char consumer_op[64];
    char producer_wait_reason[128];
    char consumer_wait_reason[128];
    int producer_last_item_id;
    int consumer_last_item_id;

    int mutex_locked;
    char mutex_owner[16];
    int critical_section_active;
    char critical_section_detail[128];
    char last_sem_op[64];
    char last_buffer_action[16];
    int last_buffer_slot;
    char last_buffer_item[32];
    long long event_seq;

    /* Mirror state under ctrl_mutex so snapshots never block on buffer_mutex */
    BufferSlot mirror_slots[MAX_CAPACITY];
    int mirror_capacity;
    int mirror_in;
    int mirror_out;
    int mirror_count;
    int mirror_produced;
    int mirror_consumed;

    /* Dedicated race condition demonstration lock */
    pthread_mutex_t race_mutex;
} SyncEngine;

int engine_init(SyncEngine *eng);
void engine_destroy(SyncEngine *eng);

void engine_emit_state(SyncEngine *eng);
void engine_emit_event_rich(
    SyncEngine *eng,
    const char *category,
    const char *actor,
    const char *message,
    const char *detail,
    const char *step_explanation,
    const char *os_concept,
    const char *next_step_hint
);

void engine_emit_event(
    SyncEngine *eng,
    const char *category,
    const char *actor,
    const char *message,
    const char *detail,
    const char *step_explanation
);

void engine_start(SyncEngine *eng);
void engine_pause(SyncEngine *eng);
void engine_resume(SyncEngine *eng);
void engine_reset(SyncEngine *eng);
void engine_shutdown(SyncEngine *eng);
void engine_step(SyncEngine *eng, const char *target);
void engine_set_step_mode(SyncEngine *eng, int enabled);
void engine_handle_command_json(SyncEngine *eng, const char *line);
void engine_run_race_demo(SyncEngine *eng, int use_mutex, int num_threads, int iterations);

const char *sim_status_str(SimStatus s);
const char *thread_state_str(ThreadState s);
long long engine_now_ms(void);

#endif /* SYNCHRONIZATION_H */
