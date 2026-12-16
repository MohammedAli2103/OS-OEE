import { useRef, useState } from 'react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { LearnHowItWorks } from './components/LearnHowItWorks';
import { SimpleControls } from './components/SimpleControls';
import { SimpleStage } from './components/SimpleStage';
import { SimpleSyncPanel } from './components/SimpleSyncPanel';
import { UnderstandCodePanel } from './components/UnderstandCodePanel';
import { VivaQuestionsView } from './components/VivaQuestionsView';
import { WhatsHappeningBox } from './components/WhatsHappeningBox';
import { useSimulatorStream } from './hooks/useSimulatorStream';
import { api } from './services/api';

const NAV_ITEMS = [
  { id: 'simulation', label: 'Simulation' },
  { id: 'learn', label: 'Learn Concepts' },
  { id: 'code', label: 'Understand the Code' },
  { id: 'viva', label: 'Viva Questions' }
];

export function App() {
  const {
    simState,
    events,
    raceHistory,
    engineStatus,
    connected,
    lastError,
    setLastError,
    runAction
  } = useSimulatorStream();

  const [activeTab, setActiveTab] = useState('simulation');
  const speedTimerRef = useRef({ producer: null, consumer: null });

  const handleControlAction = async (action, arg) => {
    switch (action) {
      case 'start':
        return runAction(async () => {
          if (simState?.step_mode) await api.setStepMode(false);
          return api.start();
        });
      case 'pause':
        return runAction(() => api.pause());
      case 'resume':
        return runAction(async () => {
          if (simState?.step_mode) await api.setStepMode(false);
          return api.resume();
        });
      case 'step':
        return runAction(() => api.step('auto'));
      case 'reset':
        return runAction(async () => {
          await api.reset();
          if (simState?.step_mode) await api.setStepMode(false);
        });
      case 'setCapacity':
        return runAction(() => api.setConfig({ capacity: arg }));
      default:
        return null;
    }
  };

  const handleSpeedChange = (actor, ms) => {
    const key = actor === 'producer' ? 'producer' : 'consumer';
    if (speedTimerRef.current[key]) {
      clearTimeout(speedTimerRef.current[key]);
    }
    speedTimerRef.current[key] = setTimeout(() => {
      const payload =
        actor === 'producer' ? { producer_delay_ms: ms } : { consumer_delay_ms: ms };
      runAction(() => api.setConfig(payload)).catch(() => {});
    }, 60);
  };

  return (
    <div className="page-shell">
      <div className="page-container">
        <header className="simple-header">
          <div className="header-left">
            <h1>Producer–Consumer Simulator</h1>
            <p>Interactive Operating Systems Synchronization (C Pthreads • Mutex • Semaphores)</p>
          </div>

          <div className="header-right">
            <span className={`conn-pill ${connected && engineStatus?.running ? 'conn-ok' : 'conn-err'}`}>
              <span className="conn-dot" />
              {connected && engineStatus?.running
                ? `Live C Engine (PID ${engineStatus.pid})`
                : 'Engine Disconnected'}
            </span>
            {!engineStatus?.running && (
              <button
                className="btn btn-neutral"
                onClick={() => runAction(() => api.restartEngine())}
              >
                <RefreshCw size={14} /> Restart
              </button>
            )}
          </div>
        </header>

        <nav className="simple-nav" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-tab ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {lastError && (
          <div className="alert-banner" role="alert">
            <AlertCircle size={16} />
            <span>{lastError}</span>
            <button
              className="alert-close"
              onClick={() => setLastError(null)}
              aria-label="Dismiss error"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {activeTab === 'simulation' && (
          <main className="sim-main">
            <SimpleControls simState={simState} onAction={handleControlAction} />
            <SimpleStage simState={simState} onSpeedChange={handleSpeedChange} />
            <WhatsHappeningBox simState={simState} events={events} />
            <SimpleSyncPanel simState={simState} />
          </main>
        )}

        {activeTab === 'learn' && (
          <LearnHowItWorks
            raceHistory={raceHistory}
            onGoToSimulator={async () => {
              await runAction(() => api.reset());
              setActiveTab('simulation');
            }}
          />
        )}

        {activeTab === 'code' && <UnderstandCodePanel simState={simState} />}

        {activeTab === 'viva' && <VivaQuestionsView />}
      </div>
    </div>
  );
}

export default App;
