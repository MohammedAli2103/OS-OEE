import { useState } from 'react';
import { QuizPanel } from './QuizPanel';

const VIVA_QA = [
  {
    q: 'What is the Producer–Consumer Problem?',
    a: 'A synchronization problem where a Producer creates items into a fixed-size shared buffer and a Consumer removes them concurrently without overflow, underflow, or race conditions.'
  },
  {
    q: 'Why is synchronization implemented in C instead of JavaScript?',
    a: 'JavaScript is single-threaded on an event loop. C with POSIX Pthreads runs real OS threads scheduled preemptively by the operating system.'
  },
  {
    q: 'What is the difference between a Mutex and a Semaphore?',
    a: 'A Mutex enforces ownership and mutual exclusion (who locks it must unlock it). A Semaphore is a signaling counter where one thread calls sem_post() to wake another waiting in sem_wait().'
  },
  {
    q: 'Why are two semaphores (empty and full) and one mutex used?',
    a: 'empty_sem blocks Producer when full; full_sem blocks Consumer when empty; buffer_mutex ensures only one thread enters the critical section at a time.'
  },
  {
    q: 'What happens if you call pthread_mutex_lock() BEFORE sem_wait()?',
    a: 'Deadlock! If the buffer is full or empty, the thread sleeps inside sem_wait() while holding the mutex, preventing the other thread from ever entering to free or fill a slot.'
  },
  {
    q: 'Why use a Circular Buffer instead of a normal linear array?',
    a: 'Modulo wrap-around (index + 1) % capacity reuses freed slots in O(1) time without shifting elements left on every removal.'
  },
  {
    q: 'What is a Critical Section?',
    a: 'The code region that accesses shared mutable state (buffer slots, in_index, out_index, buffer_count), protected by pthread_mutex_lock() and pthread_mutex_unlock().'
  },
  {
    q: 'What is a Race Condition?',
    a: 'A concurrency bug where two threads modify shared data simultaneously without a lock, causing lost or corrupted updates.'
  },
  {
    q: 'How does Step Mode work in this application?',
    a: 'Each C operation passes through a POSIX condition variable gate (pthread_cond_wait on step_cond). Clicking Step sends a STEP command to C to release one operation at a time.'
  },
  {
    q: 'How do you prevent threads from hanging on Reset or Shutdown?',
    a: 'The controller sets stop_requested = 1, broadcasts condition variables, posts both semaphores to wake blocked threads, and joins both threads with pthread_join().'
  }
];

export function VivaQuestionsView() {
  const [mode, setMode] = useState('qa');

  return (
    <div className="viva-wrap">
      <div className="sub-tabs">
        <button
          className={`sub-tab ${mode === 'qa' ? 'active' : ''}`}
          onClick={() => setMode('qa')}
        >
          Common Viva Q&amp;A
        </button>
        <button
          className={`sub-tab ${mode === 'quiz' ? 'active' : ''}`}
          onClick={() => setMode('quiz')}
        >
          Practice Quiz (22 Questions)
        </button>
      </div>

      {mode === 'qa' ? (
        <section className="card viva-list-card">
          <h2>Important Viva Questions &amp; Answers</h2>
          <p className="viva-intro">
            Clear, beginner-friendly answers you can use when explaining this project to faculty.
          </p>
          <div className="viva-items">
            {VIVA_QA.map((item, idx) => (
              <div key={idx} className="viva-item">
                <div className="viva-q">
                  {idx + 1}. {item.q}
                </div>
                <div className="viva-a">{item.a}</div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <QuizPanel />
      )}
    </div>
  );
}
