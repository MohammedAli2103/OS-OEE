import { HelpCircle } from 'lucide-react';

export function TermTooltip({ label, tip }) {
  return (
    <span className="term-tooltip-wrap" tabIndex={0}>
      <span className="term-tooltip-label">{label}</span>
      <HelpCircle size={12} className="term-tooltip-icon" />
      <span className="term-tooltip-bubble" role="tooltip">
        {tip}
      </span>
    </span>
  );
}
