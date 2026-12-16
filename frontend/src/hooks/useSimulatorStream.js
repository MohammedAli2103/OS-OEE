import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

export function useSimulatorStream() {
  const [simState, setSimState] = useState(null);
  const [events, setEvents] = useState([]);
  const [raceHistory, setRaceHistory] = useState([]);
  const [engineStatus, setEngineStatus] = useState({ running: false, pid: null });
  const [connected, setConnected] = useState(false);
  const [lastError, setLastError] = useState(null);
  const esRef = useRef(null);

  useEffect(() => {
    let closed = false;

    const connect = () => {
      if (closed) return;
      const es = new EventSource('/api/events');
      esRef.current = es;

      es.onopen = () => {
        setConnected(true);
        setLastError(null);
      };

      es.onerror = () => {
        setConnected(false);
      };

      es.addEventListener('init', (e) => {
        const data = JSON.parse(e.data);
        if (data.state) setSimState(data.state);
        if (Array.isArray(data.events)) setEvents(data.events);
        if (Array.isArray(data.raceHistory)) setRaceHistory(data.raceHistory);
        if (data.engineStatus) setEngineStatus(data.engineStatus);
        setConnected(true);
      });

      es.addEventListener('STATE', (e) => {
        const data = JSON.parse(e.data);
        setSimState(data);
      });

      es.addEventListener('EVENT', (e) => {
        const ev = JSON.parse(e.data);
        setEvents((prev) => {
          const next = [...prev, ev];
          return next.length > 400 ? next.slice(next.length - 400) : next;
        });
      });

      es.addEventListener('RACE_DEMO_RESULT', (e) => {
        const res = JSON.parse(e.data);
        setRaceHistory((prev) => [res, ...prev].slice(0, 20));
      });

      es.addEventListener('ENGINE_STATUS', (e) => {
        const st = JSON.parse(e.data);
        setEngineStatus(st);
      });
    };

    connect();

    return () => {
      closed = true;
      if (esRef.current) {
        esRef.current.close();
      }
    };
  }, []);

  const clearLog = useCallback(async () => {
    setEvents([]);
    try {
      await api.clearBackendEvents();
    } catch {
      // Ignore if offline
    }
  }, []);

  const runAction = useCallback(async (fn) => {
    setLastError(null);
    try {
      return await fn();
    } catch (err) {
      setLastError(err.message);
      throw err;
    }
  }, []);

  return {
    simState,
    events,
    raceHistory,
    engineStatus,
    connected,
    lastError,
    setLastError,
    clearLog,
    runAction
  };
}
