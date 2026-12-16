import { useMemo, useState } from 'react';
import { Award, CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { QUIZ_QUESTIONS } from '../data/quizData';

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Viva-Level'];

export function QuizPanel() {
  const [levelFilter, setLevelFilter] = useState('All');
  const [answers, setAnswers] = useState({});

  const visibleQuestions = useMemo(() => {
    if (levelFilter === 'All') return QUIZ_QUESTIONS;
    return QUIZ_QUESTIONS.filter((q) => q.level === levelFilter);
  }, [levelFilter]);

  const totalAnswered = Object.keys(answers).length;
  const totalCorrect = useMemo(() => {
    return QUIZ_QUESTIONS.reduce((acc, q) => {
      return acc + (answers[q.id] === q.correctIndex ? 1 : 0);
    }, 0);
  }, [answers]);

  const handleChoose = (qId, optIdx) => {
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const resetQuiz = () => {
    setAnswers({});
  };

  return (
    <section className="panel quiz-panel">
      <div className="panel-header">
        <div className="panel-title">
          <HelpCircle size={18} className="text-amber" />
          <h2>Test Your Understanding ({QUIZ_QUESTIONS.length} Questions)</h2>
        </div>

        <div className="quiz-score-cluster">
          <span className="pill-badge tone-cyan">
            <Award size={14} /> Score: {totalCorrect} / {QUIZ_QUESTIONS.length}
          </span>
          <span className="pill-badge tone-slate">
            Answered: {totalAnswered} / {QUIZ_QUESTIONS.length}
          </span>
          <button className="btn btn-sm btn-secondary" onClick={resetQuiz}>
            <RotateCcw size={13} /> Reset Quiz
          </button>
        </div>
      </div>

      <div className="filter-strip">
        {LEVELS.map((lvl) => (
          <button
            key={lvl}
            className={`filter-chip ${levelFilter === lvl ? 'active' : ''}`}
            onClick={() => setLevelFilter(lvl)}
          >
            {lvl}
          </button>
        ))}
      </div>

      <div className="quiz-list">
        {visibleQuestions.map((q) => {
          const picked = answers[q.id];
          const answered = picked !== undefined;
          const isCorrect = picked === q.correctIndex;

          return (
            <div key={q.id} className="quiz-card">
              <div className="quiz-card-top">
                <span className="pill-badge tone-indigo">{q.topic}</span>
                <span
                  className={`pill-badge ${
                    q.level === 'Viva-Level'
                      ? 'tone-rose'
                      : q.level === 'Intermediate'
                        ? 'tone-amber'
                        : 'tone-green'
                  }`}
                >
                  {q.level}
                </span>
              </div>

              <h3 className="quiz-q-title">
                Q{q.id}. {q.question}
              </h3>

              <div className="kc-options">
                {q.options.map((opt, idx) => {
                  let cls = 'kc-option';
                  if (answered) {
                    if (idx === q.correctIndex) cls += ' kc-correct';
                    else if (idx === picked) cls += ' kc-wrong';
                  }
                  return (
                    <button key={idx} className={cls} onClick={() => handleChoose(q.id, idx)}>
                      <span className="kc-letter">{String.fromCharCode(65 + idx)}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {answered && (
                <div className={`kc-feedback ${isCorrect ? 'fb-ok' : 'fb-err'}`}>
                  {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <div>
                    <strong>
                      {isCorrect
                        ? 'Correct! '
                        : `Incorrect — Correct Answer: ${String.fromCharCode(65 + q.correctIndex)}. `}
                    </strong>
                    {q.explanation}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
