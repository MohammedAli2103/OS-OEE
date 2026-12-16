import { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Code2, Cpu, FileCode2, ShieldAlert } from 'lucide-react';
import { CODE_TOPICS } from '../data/codeExplanationsData';
import { api } from '../services/api';

function extractSnippet(fileContent, searchPattern, contextBefore, contextAfter) {
  if (!fileContent) return { code: '// Loading actual C source...', startLine: 1 };
  const lines = fileContent.split(/\r?\n/);
  const norm = fileContent.replace(/\r\n/g, '\n');
  const idx = norm.indexOf(searchPattern);
  if (idx === -1) {
    return { code: `// Pattern not found: ${searchPattern}`, startLine: 1 };
  }
  const lineIdx = norm.slice(0, idx).split('\n').length - 1;
  const start = Math.max(0, lineIdx - contextBefore);
  const end = Math.min(lines.length - 1, lineIdx + contextAfter);
  return {
    code: lines.slice(start, end + 1).join('\n'),
    startLine: start + 1
  };
}

export function UnderstandCodePanel({ simState }) {
  const [sourceFiles, setSourceFiles] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selectedId, setSelectedId] = useState(CODE_TOPICS[0].id);

  useEffect(() => {
    let cancelled = false;
    api
      .getSource()
      .then((res) => {
        if (!cancelled) setSourceFiles(res.files);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentProdOp = simState?.producer?.current_op ?? '';
  const currentConsOp = simState?.consumer?.current_op ?? '';

  const selectedTopic = useMemo(
    () => CODE_TOPICS.find((t) => t.id === selectedId) ?? CODE_TOPICS[0],
    [selectedId]
  );

  const snippet = useMemo(() => {
    const content = sourceFiles?.[selectedTopic.file];
    return extractSnippet(
      content,
      selectedTopic.searchPattern,
      selectedTopic.contextBefore,
      selectedTopic.contextAfter
    );
  }, [sourceFiles, selectedTopic]);

  const isTopicLiveActive = (topic) =>
    topic.activeWhenOps?.includes(currentProdOp) || topic.activeWhenOps?.includes(currentConsOp);

  return (
    <div className="learn-layout">
      <aside className="panel learn-sidebar">
        <div className="panel-header">
          <div className="panel-title">
            <Code2 size={17} className="text-violet" />
            <h2>Understand The Code</h2>
          </div>
          <span className="pill-badge tone-amber">Live C Source</span>
        </div>

        <div className="lesson-list">
          {CODE_TOPICS.map((topic) => {
            const liveActive = isTopicLiveActive(topic);
            return (
              <button
                key={topic.id}
                className={`lesson-nav-item ${topic.id === selectedId ? 'active' : ''} ${
                  liveActive ? 'live-code-active' : ''
                }`}
                onClick={() => setSelectedId(topic.id)}
              >
                <FileCode2 size={14} className="text-violet" />
                <span className="lesson-nav-title mono">{topic.title}</span>
                {liveActive && <span className="live-dot" title="Currently executing in C engine" />}
              </button>
            );
          })}
        </div>
      </aside>

      <section className="panel learn-content">
        <div className="lesson-top-bar">
          <span className="pill-badge tone-cyan">{selectedTopic.category}</span>
          <span className="mono text-muted">
            engine/{selectedTopic.file} (Line {snippet.startLine}+)
          </span>
        </div>

        <div className="code-title-row">
          <h2 className="lesson-heading mono">{selectedTopic.title}</h2>
          {isTopicLiveActive(selectedTopic) && (
            <span className="status-badge tone-green pulse-badge">
              <Activity size={13} /> EXECUTING NOW
            </span>
          )}
        </div>

        {loadError && (
          <div className="wait-banner wait-blocked">
            <AlertTriangle size={15} />
            <span>Could not load live C source from backend: {loadError}</span>
          </div>
        )}

        <div className="code-viewer-box">
          <div className="code-viewer-head mono">
            <span>engine/{selectedTopic.file}</span>
            <span>Synced directly from repository disk</span>
          </div>
          <div className="code-lines-scroll mono">
            {snippet.code.split('\n').map((line, i) => (
              <div key={i} className="code-line-row">
                <span className="code-ln">{snippet.startLine + i}</span>
                <span className="code-txt">{line || ' '}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="edu-two-col">
          <div className="edu-box">
            <h3>What This Code Does</h3>
            <p>{selectedTopic.whatItDoes}</p>
          </div>
          <div className="edu-box">
            <h3>
              <Cpu size={15} className="text-producer" /> OS Concept Demonstrated
            </h3>
            <p>
              <strong>{selectedTopic.osConcept}</strong>
            </p>
          </div>
        </div>

        <div className="edu-two-col">
          <div className="edu-box edu-box-app">
            <h3>Why It Is Needed</h3>
            <p>{selectedTopic.whyNeeded}</p>
          </div>
          <div className="edu-box edu-box-danger">
            <h3>
              <ShieldAlert size={15} className="text-rose" /> What Would Happen Without It
            </h3>
            <p>{selectedTopic.withoutIt}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
