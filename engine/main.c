#include "synchronization.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    /* Ensure unbuffered stdout for immediate JSON event delivery over pipes */
    setvbuf(stdout, NULL, _IONBF, 0);

    SyncEngine eng;
    if (engine_init(&eng) != 0) {
        fprintf(stderr, "Failed to initialize synchronization engine\n");
        return 1;
    }

    engine_emit_event(
        &eng,
        "INFO",
        "SYSTEM",
        "C Synchronization Engine initialized",
        "POSIX pthreads, mutex, and semaphores ready",
        NULL
    );
    engine_emit_state(&eng);

    char line[2048];
    while (fgets(line, sizeof(line), stdin) != NULL) {
        /* Trim trailing CR/LF */
        size_t len = strlen(line);
        while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) {
            line[--len] = '\0';
        }
        if (len == 0) continue;

        engine_handle_command_json(&eng, line);

        pthread_mutex_lock(&eng.ctrl_mutex);
        int should_exit = eng.shutdown_requested;
        pthread_mutex_unlock(&eng.ctrl_mutex);
        if (should_exit) break;
    }

    pthread_mutex_lock(&eng.ctrl_mutex);
    int already_shut_down = eng.shutdown_requested;
    pthread_mutex_unlock(&eng.ctrl_mutex);
    if (!already_shut_down) {
        engine_shutdown(&eng);
    }

    engine_destroy(&eng);
    return 0;
}
