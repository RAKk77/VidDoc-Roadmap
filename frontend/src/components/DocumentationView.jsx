import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, Download, FileText } from 'lucide-react';

function slugifyFilename(title = 'viddoc-notes') {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'viddoc-notes'
  );
}

export default function DocumentationView({ title, markdown = '', t }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy markdown:', err);
    }
  };

  const handleExport = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slugifyFilename(title)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!markdown) {
    return (
      <div className="animate-fade-in rounded-3xl border border-dashed border-claude-border bg-white p-12 text-center dark:border-claude-darkBorder dark:bg-claude-surface">
        <FileText className="mx-auto mb-3 h-7 w-7 text-claude-muted dark:text-claude-darkMuted" />
        <p className="text-sm font-medium text-claude-ink dark:text-claude-cream">
          {t.noDocs}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-up overflow-hidden rounded-3xl border border-claude-border bg-white shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
      {/* Editorial Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-claude-border bg-claude-sand/70 px-5 py-3.5 dark:border-claude-darkBorder dark:bg-claude-elevated/60 sm:px-7">
        <span className="text-xs font-semibold uppercase tracking-wider text-claude-subtext dark:text-claude-darkMuted">
          {t.studyGuideTitle}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-white px-3.5 py-2 text-xs font-medium text-claude-ink shadow-sm transition hover:-translate-y-0.5 hover:bg-claude-cream dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:hover:bg-claude-elevated"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-claude-olive" />
                {t.copied}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                {t.copyMarkdown}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-claude-terracotta px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-claude-terracottaHover"
          >
            <Download className="h-3.5 w-3.5" />
            {t.exportMd}
          </button>
        </div>
      </div>

      {/* Rendered Markdown Study Guide */}
      <article className="claude-prose prose prose-stone max-w-none px-5 py-7 dark:prose-invert sm:px-8 sm:py-9 lg:px-10 prose-headings:text-claude-ink dark:prose-headings:text-claude-cream prose-p:text-claude-subtext dark:prose-p:text-claude-darkMuted prose-strong:text-claude-ink dark:prose-strong:text-claude-cream prose-a:text-claude-terracotta prose-pre:rounded-2xl prose-pre:border prose-pre:border-claude-darkBorder prose-pre:bg-claude-obsidian prose-code:rounded prose-code:bg-claude-sand prose-code:px-1.5 prose-code:py-0.5 prose-code:text-claude-ink prose-code:before:content-none prose-code:after:content-none dark:prose-code:bg-claude-elevated dark:prose-code:text-claude-cream">
        <div className="overflow-x-auto">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code: ({ node, ...props }) => <code translate="no" {...props} />,
              pre: ({ node, ...props }) => (
                <pre translate="no" className="overflow-x-auto" {...props} />
              ),
              table: ({ node, ...props }) => (
                <div className="my-4 w-full overflow-x-auto rounded-xl">
                  <table {...props} />
                </div>
              ),
              a: ({ node, ...props }) => (
                <a target="_blank" rel="noopener noreferrer" {...props} />
              ),
            }}
          >
            {markdown}
          </ReactMarkdown>
        </div>
      </article>
    </div>
  );
}
