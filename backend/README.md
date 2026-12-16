# Producer-Consumer Express Backend

Node.js + Express backend bridging the compiled C POSIX synchronization engine (`../engine/sync_engine` or `sync_engine.exe`) with the React dashboard via HTTP REST endpoints and Server-Sent Events (SSE).

## Endpoints

- `GET /api/health` — Backend and C engine health status
- `GET /api/state` — Latest state snapshot, cached events, and race demo history
- `GET /api/events` — SSE live stream (`init`, `STATE`, `EVENT`, `RACE_DEMO_RESULT`, `ENGINE_STATUS`)
- `POST /api/simulation/start`
- `POST /api/simulation/pause`
- `POST /api/simulation/resume`
- `POST /api/simulation/reset`
- `POST /api/simulation/step` (`{ "target": "auto" | "producer" | "consumer" }`)
- `POST /api/simulation/step-mode` (`{ "enabled": true | false }`)
- `POST /api/simulation/config` (`{ capacity, max_items, producer_delay_ms, consumer_delay_ms, cs_delay_ms }`)
- `POST /api/producer` (`{ "action": "start" | "pause" | "resume" | "enable" | "disable" }`)
- `POST /api/consumer` (`{ "action": "start" | "pause" | "resume" | "enable" | "disable" }`)
- `POST /api/race-demo` (`{ use_mutex, threads, iterations }`)
- `POST /api/events/clear`
- `POST /api/engine/restart`

## Run

```bash
npm install
npm start
```
