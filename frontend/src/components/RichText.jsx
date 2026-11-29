import React, { memo } from 'react';

/**
 * Renders plain text with inline `code` pills (instead of raw backticks)
 * and cleanly formats English + Khmer (ខ្មែរ៖) bilingual lines.
 */
function renderInlineCode(line) {
  const parts = line.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          translate="no"
          className="mx-0.5 rounded-md border border-claude-border bg-claude-sand/90 px-1.5 py-0.5 font-mono text-[0.85em] font-medium text-claude-ink dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const RichText = memo(function RichText({ text = '', className = '' }) {
  if (!text) return null;

  const lines = String(text)
    .replace(/\s+(?=ខ្មែរ៖)/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '');

  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        const isKhmerLine =
          trimmed.startsWith('ខ្មែរ៖') ||
          trimmed.startsWith('🇰🇭') ||
          /[\u1780-\u17FF]/.test(trimmed);

        return (
          <p
            key={idx}
            lang={isKhmerLine ? 'km' : 'en'}
            className={
              isKhmerLine
                ? 'font-khmer leading-[1.95] text-claude-ink/90 dark:text-claude-cream/90'
                : 'leading-relaxed'
            }
          >
            {renderInlineCode(trimmed)}
          </p>
        );
      })}
    </div>
  );
});

export default RichText;

