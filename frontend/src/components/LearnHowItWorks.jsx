import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  FlaskConical,
  Lightbulb,
  XCircle
} from 'lucide-react';
import { LESSONS } from '../data/lessonsData';
import { api } from '../services/api';

export function LearnHowItWorks({ onGoToSimulator, raceHistory = [] }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [completedIds, setCompletedIds] = useState(() => new Set());
  const [runningRace, setRunningRace] = useState(false);

  const handleCompareRace = async () => {
    setRunningRace(true);
    try {
      await api.runRaceDemo({ use_mutex: false, threads: 4, iterations: 50000 });
      await api.runRaceDemo({ use_mutex: true, threads: 4, iterations: 50000 });
    } finally {
      setRunningRace(false);
    }
  };

  const latestUnsync = raceHistory.find((r) => r.use_mutex === false);
  const latestSync = raceHistory.find((r) => r.use_mutex === true);

  const lesson = LESSONS[activeIdx];
  const selectedAns = answers[lesson.id];
  const isAnswered = selectedAns !== undefined;
  const isCorrect = selectedAns === lesson.knowledgeCheck.correctIndex;

  const handleSelectOption = (optIdx) => {
    setAnswers((prev) => ({ ...prev, [lesson.id]: optIdx }));
    if (optIdx === lesson.knowledgeCheck.correctIndex) {
      setCompletedIds((prev) => {
        const next = new Set(prev);
        next.add(lesson.id);
        return next;
      });
    }
  };

  return (
    <div className="learn-layout">
      {/* Lesson Sidebar */}
      <aside className="panel learn-sidebar">
        <div className="panel-header">
          <div className="panel-title">
            <BookOpen size={17} className="text-producer" />
            <h2>Learn How It Works</h2>
          </div>
          <span className="pill-badge tone-cyan">
            {completedIds.size}/{LESSONS.length}
          </span>
        </div>

        <div className="lesson-list">
          {LESSONS.map((l, idx) => {
            const done = completedIds.has(l.id);
            return (
              <button
                key={l.id}
                className={`lesson-nav-item ${idx === activeIdx ? 'active' : ''}`}
                onClick={() => setActiveIdx(idx)}
              >
                <span className="lesson-num">{l.id}</span>
                <span className="lesson-nav-title">{l.title.replace(/^Lesson \d+:\s*/, '')}</span>
                {done && <CheckCircle2 size={14} className="text-consumer" />}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Lesson Card */}
      <section className="panel learn-content">
        <div className="lesson-top-bar">
          <span className="pill-badge tone-amber">{lesson.badge}</span>
          <div className="lesson-pager">
            <button
              className="btn btn-sm btn-secondary"
              disabled={activeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="mono text-muted">
              {activeIdx + 1} / {LESSONS.length}
            </span>
            <button
              className="btn btn-sm btn-primary"
              disabled={activeIdx === LESSONS.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(LESSONS.length - 1, i + 1))}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <h2 className="lesson-heading">{lesson.title}</h2>

        <div className="lesson-blocks">
          <div className="edu-box">
            <h3>Simple Explanation</h3>
            <p>{lesson.simpleExplanation}</p>
          </div>

          <div className="edu-two-col">
            <div className="edu-box edu-box-analogy">
              <h3>
                <Lightbulb size={15} className="text-amber" /> Real-World Analogy
              </h3>
              <p>{lesson.realWorldExample}</p>
            </div>
            <div className="edu-box edu-box-app">
              <h3>
                <Cpu size={15} className="text-producer" /> Connection to This Simulator
              </h3>
              <p>{lesson.appConnection}</p>
            </div>
          </div>

          <div className="edu-box">
            <h3>Important Terminology</h3>
            <div className="term-pills-grid">
              {lesson.terminology.map((t) => (
                <div key={t.term} className="term-mini-card">
                  <strong>{t.term}</strong>
                  <span>{t.meaning}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="edu-two-col">
            <div className="edu-box">
              <h3>Visual Diagram</h3>
              <pre className="code-pre mono">{lesson.diagram}</pre>
            </div>
            <div className="edu-box">
              <h3>
                <Code2 size={15} className="text-violet" /> Actual C Code Pattern
              </h3>
              <pre className="code-pre mono">{lesson.cCodeExample}</pre>
            </div>
          </div>

          {/* Live Race Condition Mini Experiment inside Lesson 8 */}
          {lesson.id === 8 && (
            <div className="edu-box edu-box-analogy">
              <h3>
                <FlaskConical size={15} className="producer-text" /> Try Real Race Condition Experiment (C Pthreads)
              </h3>
              <p style={{ marginBottom: '10px' }}>
                Click below to launch 4 real C threads incrementing a shared counter 50,000 times each (200,000 expected):
              </p>
              <button className="btn btn-primary" disabled={runningRace} onClick={handleCompareRace}>
                {runningRace ? 'Running...' : 'Run Unsynchronized vs Mutex Comparison'}
              </button>
              {(latestUnsync || latestSync) && (
                <div className="race-mini-results">
                  {latestUnsync && (
                    <div className="race-mini-box race-mini-bad">
                      <strong>Without Mutex:</strong> Expected {latestUnsync.expected.toLocaleString()}, Got{' '}
                      <strong>{latestUnsync.actual.toLocaleString()}</strong> (Lost {latestUnsync.lost_updates.toLocaleString()})
                    </div>
                  )}
                  {latestSync && (
                    <div className="race-mini-box race-mini-good">
                      <strong>With Mutex:</strong> Expected {latestSync.expected.toLocaleString()}, Got{' '}
                      <strong>{latestSync.actual.toLocaleString()}</strong> (Lost {latestSync.lost_updates})
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Knowledge Check */}
          <div className="edu-box knowledge-check-box">
            <h3>Knowledge Check</h3>
            <p className="kc-question">{lesson.knowledgeCheck.question}</p>
            <div className="kc-options">
              {lesson.knowledgeCheck.options.map((opt, idx) => {
                let cls = 'kc-option';
                if (isAnswered) {
                  if (idx === lesson.knowledgeCheck.correctIndex) cls += ' kc-correct';
                  else if (idx === selectedAns) cls += ' kc-wrong';
                }
                return (
                  <button key={idx} className={cls} onClick={() => handleSelectOption(idx)}>
                    <span className="kc-letter">{String.fromCharCode(65 + idx)}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
            {isAnswered && (
              <div className={`kc-feedback ${isCorrect ? 'fb-ok' : 'fb-err'}`}>
                {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                <div>
                  <strong>{isCorrect ? 'Correct! ' : 'Not quite. '}</strong>
                  {lesson.knowledgeCheck.explanation}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lesson-footer-cta">
          <button className="btn btn-outline-producer" onClick={onGoToSimulator}>
            Try This Live in Guided Execution →
          </button>
        </div>
      </section>
    </div>
  );
}
