import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquareQuote,
  MousePointerClick,
  Play,
  Presentation
} from 'lucide-react';
import { FACULTY_DEMO_STEPS } from '../data/facultyDemoData';

export function FacultyDemoMode({ onTriggerScenario }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const step = FACULTY_DEMO_STEPS[stepIdx];
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div className="learn-layout">
      <aside className="panel learn-sidebar">
        <div className="panel-header">
          <div className="panel-title">
            <Presentation size={17} className="text-consumer" />
            <h2>Faculty Demo Mode</h2>
          </div>
          <span className="pill-badge tone-cyan mono">
            <Clock size={12} /> {mm}:{ss}
          </span>
        </div>

        <div className="demo-timer-btns">
          <button
            className="btn btn-sm btn-primary"
            onClick={() => setTimerRunning((r) => !r)}
          >
            {timerRunning ? 'Pause Timer' : 'Start 6m Timer'}
          </button>
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => {
              setTimerRunning(false);
              setSeconds(0);
            }}
          >
            Reset
          </button>
        </div>

        <div className="lesson-list">
          {FACULTY_DEMO_STEPS.map((s, idx) => (
            <button
              key={s.id}
              className={`lesson-nav-item ${idx === stepIdx ? 'active' : ''}`}
              onClick={() => setStepIdx(idx)}
            >
              <span className="lesson-num">{s.id}</span>
              <span className="lesson-nav-title">{s.title}</span>
              {idx < stepIdx && <CheckCircle2 size={14} className="text-consumer" />}
            </button>
          ))}
        </div>
      </aside>

      <section className="panel learn-content">
        <div className="lesson-top-bar">
          <span className="pill-badge tone-green">Target Time: {step.duration}</span>
          <div className="lesson-pager">
            <button
              className="btn btn-sm btn-secondary"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="mono text-muted">
              Step {stepIdx + 1} / {FACULTY_DEMO_STEPS.length}
            </span>
            <button
              className="btn btn-sm btn-primary"
              disabled={stepIdx === FACULTY_DEMO_STEPS.length - 1}
              onClick={() => setStepIdx((i) => Math.min(FACULTY_DEMO_STEPS.length - 1, i + 1))}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <h2 className="lesson-heading">
          {step.id}. {step.title}
        </h2>

        {step.quickAction && (
          <div className="demo-quick-bar">
            <button
              className="btn btn-amber-solid"
              onClick={() => onTriggerScenario(step.quickAction.type)}
            >
              <Play size={14} /> {step.quickAction.label}
            </button>
            <span className="text-muted">
              Automatically configures the live C engine and opens the target view.
            </span>
          </div>
        )}

        <div className="edu-two-col">
          <div className="edu-box edu-box-app">
            <h3>
              <MousePointerClick size={15} className="text-producer" /> What to Click
            </h3>
            <p>{step.whatToClick}</p>
          </div>
          <div className="edu-box">
            <h3>What to Show on Screen</h3>
            <p>{step.whatToShow}</p>
          </div>
        </div>

        <div className="edu-box edu-box-analogy">
          <h3>
            <MessageSquareQuote size={15} className="text-amber" /> What to Explain Verbally
          </h3>
          <p className="verbal-quote">{step.verbalScript}</p>
        </div>

        <div className="edu-box">
          <h3>Likely Faculty Questions &amp; Model Answers</h3>
          <div className="faq-list">
            {step.facultyQuestions.map((fq, i) => (
              <div key={i} className="faq-item">
                <div className="faq-q">Q: {fq.q}</div>
                <div className="faq-a">A: {fq.a}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
