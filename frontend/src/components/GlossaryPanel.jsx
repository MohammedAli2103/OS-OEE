import { useMemo, useState } from 'react';
import { BookMarked, Search } from 'lucide-react';
import { GLOSSARY_TERMS } from '../data/glossaryData';

export function GlossaryPanel() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set(GLOSSARY_TERMS.map((g) => g.category));
    return ['All', ...Array.from(set)];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      const catMatch = category === 'All' || item.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.simpleDefinition.toLowerCase().includes(q) ||
        item.technicalDefinition.toLowerCase().includes(q) ||
        item.analogy.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <section className="panel glossary-panel">
      <div className="panel-header">
        <div className="panel-title">
          <BookMarked size={18} className="text-cyan" />
          <h2>Operating Systems Glossary ({filtered.length} terms)</h2>
        </div>

        <div className="glossary-search">
          <Search size={15} className="text-muted" />
          <input
            type="text"
            placeholder="Search terms (e.g. mutex, deadlock, semaphore)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="filter-strip">
        {categories.map((c) => (
          <button
            key={c}
            className={`filter-chip ${category === c ? 'active' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="glossary-grid">
        {filtered.length === 0 ? (
          <div className="empty-state">No OS terms match "{query}".</div>
        ) : (
          filtered.map((g) => (
            <article key={g.term} className="glossary-card">
              <div className="glossary-card-head">
                <h3>{g.term}</h3>
                <span className="pill-badge tone-indigo">{g.category}</span>
              </div>
              <div className="glossary-field">
                <span className="g-label">Simple Definition</span>
                <p>{g.simpleDefinition}</p>
              </div>
              <div className="glossary-field">
                <span className="g-label">Real-World Analogy</span>
                <p>{g.analogy}</p>
              </div>
              <div className="glossary-field">
                <span className="g-label">Technical Definition</span>
                <p>{g.technicalDefinition}</p>
              </div>
              <div className="glossary-field">
                <span className="g-label">In This Project</span>
                <p className="mono">{g.projectExample}</p>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
