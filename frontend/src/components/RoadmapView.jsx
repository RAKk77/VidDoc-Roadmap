import React, { memo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  PlayCircle,
  RotateCcw,
  Layers,
  Lightbulb,
  BookOpenCheck,
  MessageSquareText,
  ListOrdered,
  Code2,
  Copy,
  Check,
  Wrench,
  Sparkles,
  ChevronDown,
  ChevronsUpDown,
  AlertTriangle,
  Terminal,
} from 'lucide-react';
import RichText from './RichText.jsx';

function PhaseCodeBlock({ code, title, copyLabel, copiedLabel }) {
  const [copied, setCopied] = useState(false);
  if (!code || !code.trim()) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-claude-darkBorder bg-claude-obsidian text-claude-cream shadow-sm">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 py-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-darkMuted">
          <Code2 className="h-3.5 w-3.5 text-claude-terracotta" />
          {title}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-claude-darkMuted transition hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              {copiedLabel}
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              {copyLabel}
            </>
          )}
        </button>
      </div>
      <pre
        translate="no"
        className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#F4F3EE]"
      >
        <code translate="no">{code.trim()}</code>
      </pre>
    </div>
  );
}

const RoadmapView = memo(function RoadmapView({
  lessonId,
  roadmap = [],
  completedItems = {},
  t,
  onToggleItem,
  onResetProgress,
}) {
  const [collapsedPhases, setCollapsedPhases] = useState({});

  const togglePhaseCollapsed = (stepNumber) => {
    setCollapsedPhases((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  };

  const allCollapsed =
    roadmap.length > 0 && roadmap.every((phase) => Boolean(collapsedPhases[phase.stepNumber]));

  const handleToggleAll = () => {
    if (allCollapsed) {
      setCollapsedPhases({});
    } else {
      const next = {};
      roadmap.forEach((phase) => {
        next[phase.stepNumber] = true;
      });
      setCollapsedPhases(next);
    }
  };

  const handleJumpToPhase = (stepNumber) => {
    setCollapsedPhases((prev) => ({ ...prev, [stepNumber]: false }));
    const el = document.getElementById(`roadmap-phase-${lessonId}-${stepNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const totalActions = roadmap.reduce(
    (acc, step) => acc + (Array.isArray(step.actionItems) ? step.actionItems.length : 0),
    0
  );

  let completedCount = 0;
  roadmap.forEach((step) => {
    (step.actionItems || []).forEach((_, idx) => {
      if (completedItems[`${lessonId}:${step.stepNumber}:${idx}`]) {
        completedCount += 1;
      }
    });
  });

  const progressPercent =
    totalActions > 0 ? Math.round((completedCount / totalActions) * 100) : 0;

  if (!roadmap.length) {
    return (
      <div className="animate-fade-in rounded-3xl border border-dashed border-claude-border bg-white p-12 text-center dark:border-claude-darkBorder dark:bg-claude-surface">
        <Layers className="mx-auto mb-3 h-7 w-7 text-claude-muted dark:text-claude-darkMuted" />
        <p className="text-sm font-medium text-claude-ink dark:text-claude-cream">
          {t.noRoadmap}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6">
      {/* Editorial Study Progress Card */}
      <div className="rounded-3xl border border-claude-border bg-white p-5 shadow-sm transition-colors duration-300 dark:border-claude-darkBorder dark:bg-claude-surface sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-base">
              {t.learningProgress}
            </h3>
            <p className="text-xs text-claude-muted dark:text-claude-darkMuted sm:text-sm">
              {t.stepsCompleted(completedCount, totalActions, progressPercent)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {roadmap.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-cream px-3 py-1.5 text-xs font-medium text-claude-subtext transition hover:border-claude-terracotta/40 hover:text-claude-ink active:scale-[0.98] dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted dark:hover:text-claude-cream"
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                {allCollapsed ? t.expandAll || 'Expand All' : t.collapseAll || 'Collapse All'}
              </button>
            )}

            {completedCount > 0 && (
              <button
                type="button"
                onClick={() => onResetProgress(lessonId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-cream px-3 py-1.5 text-xs font-medium text-claude-subtext transition hover:border-claude-terracotta/40 hover:text-claude-ink active:scale-[0.98] dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted dark:hover:text-claude-cream"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.reset}
              </button>
            )}
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-claude-sand dark:bg-claude-elevated">
          <div
            className="h-full rounded-full bg-gradient-to-r from-claude-terracotta to-claude-olive transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Quick Phase Jump Pills for effortless study navigation on mobile & desktop */}
        {roadmap.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {roadmap.map((phase) => {
              const pItems = Array.isArray(phase.actionItems) ? phase.actionItems : [];
              const pDone =
                pItems.length > 0 &&
                pItems.every((_, idx) => completedItems[`${lessonId}:${phase.stepNumber}:${idx}`]);
              return (
                <button
                  key={phase.stepNumber}
                  type="button"
                  onClick={() => handleJumpToPhase(phase.stepNumber)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
                    pDone
                      ? 'border-claude-olive/40 bg-claude-olive/10 text-claude-olive'
                      : 'border-claude-border bg-claude-cream/80 text-claude-subtext hover:border-claude-terracotta/40 hover:text-claude-ink dark:border-claude-darkBorder dark:bg-claude-elevated/70 dark:text-claude-darkMuted dark:hover:text-claude-cream'
                  }`}
                >
                  {pDone && <CheckCircle2 className="h-3 w-3" />}
                  <span>
                    {t.phase} {phase.stepNumber}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Vertical Timeline */}
      <div className="relative space-y-5 sm:space-y-6 sm:before:absolute sm:before:bottom-8 sm:before:left-5 sm:before:top-8 sm:before:w-[2px] sm:before:bg-claude-stone dark:sm:before:bg-claude-darkBorder">
        {roadmap.map((phase, index) => {
          const items = Array.isArray(phase.actionItems) ? phase.actionItems : [];
          const phaseCompletedCount = items.filter(
            (_, idx) => completedItems[`${lessonId}:${phase.stepNumber}:${idx}`]
          ).length;
          const isPhaseDone = items.length > 0 && phaseCompletedCount === items.length;
          const isCollapsed = Boolean(collapsedPhases[phase.stepNumber]);
          const staggerClass = `stagger-${Math.min(index + 1, 6)}`;

          return (
            <div
              key={phase.stepNumber}
              id={`roadmap-phase-${lessonId}-${phase.stepNumber}`}
              className={`animate-fade-up cv-auto scroll-mt-24 ${staggerClass} relative flex flex-col gap-3 sm:flex-row sm:gap-5`}
            >
              {/* Phase Number Indicator */}
              <div className="flex items-center gap-3 sm:block">
                <div
                  className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 text-sm font-semibold transition-all duration-300 ${
                    isPhaseDone
                      ? 'border-claude-olive bg-claude-olive text-white shadow-sm'
                      : 'border-claude-terracotta/50 bg-claude-cream text-claude-terracotta dark:bg-claude-obsidian'
                  }`}
                >
                  {isPhaseDone ? <CheckCircle2 className="h-5 w-5" /> : phase.stepNumber}
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-claude-terracotta sm:hidden">
                  {t.phase} {phase.stepNumber}
                </span>
              </div>

              {/* Phase Content Card */}
              <div
                className={`gpu-card flex-1 rounded-3xl border p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md sm:p-6 ${
                  isPhaseDone
                    ? 'border-claude-olive/40 bg-claude-olive/[0.05] dark:bg-claude-olive/[0.08]'
                    : 'border-claude-border bg-white dark:border-claude-darkBorder dark:bg-claude-surface'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                  <div>
                    <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-claude-terracotta sm:inline-block">
                      {t.phase} {phase.stepNumber}
                    </span>
                    <h4 className="text-base font-semibold leading-snug text-claude-ink dark:text-claude-cream sm:mt-0.5 sm:text-lg">
                      {phase.phaseTitle}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {phase.timestamp && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-claude-terracotta/25 bg-claude-terracotta/10 px-2.5 py-1 font-mono text-xs font-medium text-claude-terracotta">
                        <PlayCircle className="h-3.5 w-3.5" />
                        {phase.timestamp}
                      </span>
                    )}
                    {phase.durationEstimate && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-sand/80 px-2.5 py-1 text-xs font-medium text-claude-subtext dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted">
                        <Clock className="h-3.5 w-3.5" />
                        {phase.durationEstimate}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => togglePhaseCollapsed(phase.stepNumber)}
                      aria-expanded={!isCollapsed}
                      aria-label={isCollapsed ? 'Expand phase' : 'Collapse phase'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-claude-border bg-claude-cream/80 text-claude-subtext transition hover:border-claude-terracotta/40 hover:text-claude-ink active:scale-95 dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted dark:hover:text-claude-cream"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-300 ${
                          isCollapsed ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="animate-fade-in">

                {/* "In Simple Words" Easy Interpretation Callout */}
                {phase.simpleExplanation && (
                  <div className="mt-4 rounded-2xl border border-claude-terracotta/20 bg-claude-terracotta/[0.06] p-4 dark:bg-claude-terracotta/[0.1]">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-terracotta">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      {t.inSimpleWords}
                    </div>
                    <RichText
                      text={phase.simpleExplanation}
                      className="text-sm text-claude-ink dark:text-claude-cream"
                    />
                  </div>
                )}

                {/* Core Concept Explanation */}
                <RichText
                  text={phase.coreConcept}
                  className="mt-4 text-sm text-claude-subtext dark:text-claude-darkMuted"
                />

                {/* Preparation & Setup Guide */}
                {phase.preparation && (
                  <div className="mt-4 rounded-2xl border border-claude-blue/20 bg-claude-blue/[0.05] p-4 dark:border-claude-blue/25 dark:bg-claude-blue/[0.08]">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-blue">
                      <Wrench className="h-3.5 w-3.5" />
                      {t.preparationTitle || 'Preparation & Setup'}
                    </div>
                    <RichText
                      text={phase.preparation}
                      className="text-sm text-claude-ink dark:text-claude-cream"
                    />
                  </div>
                )}

                {/* Detailed Numbered Step-by-Step Walkthrough */}
                {Array.isArray(phase.stepByStepGuide) && phase.stepByStepGuide.length > 0 && (
                  <div className="mt-5 rounded-2xl border border-claude-border bg-claude-cream/85 p-4 dark:border-claude-darkBorder dark:bg-claude-obsidian/55">
                    <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-terracotta">
                      <ListOrdered className="h-3.5 w-3.5" />
                      {t.stepByStepTitle || 'Step-by-Step Explanation'}
                    </div>
                    <ol className="space-y-3">
                      {phase.stepByStepGuide.map((stepText, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-claude-terracotta/15 font-mono text-xs font-bold text-claude-terracotta">
                            {idx + 1}
                          </span>
                          <RichText
                            text={stepText}
                            className="flex-1 text-sm text-claude-ink dark:text-claude-cream"
                          />
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Practical Phase Code Snippet */}
                {phase.codeExample && (
                  <PhaseCodeBlock
                    code={phase.codeExample}
                    title={t.codeExampleTitle || 'Code Example'}
                    copyLabel={t.copyCode || 'Copy'}
                    copiedLabel={t.copied || 'Copied!'}
                  />
                )}

                {/* Granular Line-by-Line Code Explanation */}
                {Array.isArray(phase.codeBreakdown) && phase.codeBreakdown.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-claude-border bg-claude-sand/55 p-4 dark:border-claude-darkBorder dark:bg-claude-obsidian/65">
                    <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-ink dark:text-claude-cream">
                      <Terminal className="h-3.5 w-3.5 text-claude-terracotta" />
                      {t.codeBreakdownTitle || 'Line-by-Line Code Explanation'}
                    </div>
                    <ul className="space-y-2.5">
                      {phase.codeBreakdown.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-claude-ink dark:text-claude-cream">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-claude-terracotta" />
                          <RichText text={item} className="flex-1" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Deep Problem & Complete Solution Walkthrough */}
                {phase.solutionWalkthrough && (
                  <div className="mt-4 rounded-2xl border border-claude-olive/25 bg-claude-olive/[0.06] p-4 dark:border-claude-olive/30 dark:bg-claude-olive/[0.1]">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-olive">
                      <Sparkles className="h-3.5 w-3.5" />
                      {t.solutionTitle || 'Problem & Complete Solution'}
                    </div>
                    <RichText
                      text={phase.solutionWalkthrough}
                      className="text-sm text-claude-ink dark:text-claude-cream"
                    />
                  </div>
                )}

                {/* Common Mistakes & Exact Fixes */}
                {Array.isArray(phase.commonMistakes) && phase.commonMistakes.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 dark:border-amber-400/25 dark:bg-amber-400/[0.08]">
                    <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {t.commonMistakesTitle || 'Common Mistakes & How to Fix'}
                    </div>
                    <ul className="space-y-2.5">
                      {phase.commonMistakes.map((mistake, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-claude-ink dark:text-claude-cream">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                          <RichText text={mistake} className="flex-1" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Responsive Two-Column Knowledge Grid on Medium/Large Screens */}
                {(Array.isArray(phase.keyTakeaways) && phase.keyTakeaways.length > 0) ||
                phase.realWorldExample ? (
                  <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {Array.isArray(phase.keyTakeaways) && phase.keyTakeaways.length > 0 && (
                      <div className="rounded-2xl border border-claude-border bg-claude-sand/65 p-4 dark:border-claude-darkBorder dark:bg-claude-elevated/70">
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-blue">
                          <BookOpenCheck className="h-3.5 w-3.5" />
                          {t.keyTakeaways}
                        </div>
                        <ul className="space-y-2.5 text-sm text-claude-ink dark:text-claude-cream">
                          {phase.keyTakeaways.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-claude-blue" />
                              <RichText text={point} className="flex-1" />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {phase.realWorldExample && (
                      <div className="rounded-2xl border border-claude-border bg-claude-sand/65 p-4 dark:border-claude-darkBorder dark:bg-claude-elevated/70">
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-claude-olive">
                          <Lightbulb className="h-3.5 w-3.5" />
                          {t.realWorldExample}
                        </div>
                        <RichText
                          text={phase.realWorldExample}
                          className="text-sm text-claude-ink dark:text-claude-cream"
                        />
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Interactive Action Checklist */}
                {items.length > 0 && (
                  <div className="mt-5 border-t border-claude-border pt-4 dark:border-claude-darkBorder">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-muted dark:text-claude-darkMuted">
                        {t.practiceChecklist}
                      </span>
                      <span className="text-xs font-medium text-claude-muted dark:text-claude-darkMuted">
                        {phaseCompletedCount}/{items.length} {t.doneLabel}
                      </span>
                    </div>

                    <ul className="space-y-1.5">
                      {items.map((itemText, idx) => {
                        const itemKey = `${lessonId}:${phase.stepNumber}:${idx}`;
                        const checked = Boolean(completedItems[itemKey]);

                        return (
                          <li key={itemKey}>
                            <button
                              type="button"
                              onClick={() => onToggleItem(itemKey)}
                              className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left transition-all duration-200 hover:bg-claude-sand/80 dark:hover:bg-claude-elevated"
                            >
                              {checked ? (
                                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-claude-olive transition-transform duration-200 scale-105" />
                              ) : (
                                <Circle className="mt-1 h-4 w-4 shrink-0 text-claude-muted/70 dark:text-claude-darkMuted/70" />
                              )}
                              <RichText
                                text={itemText}
                                className={`flex-1 text-sm transition-colors duration-200 ${
                                  checked
                                    ? 'text-claude-muted line-through dark:text-claude-darkMuted/60'
                                    : 'text-claude-ink dark:text-claude-cream'
                                }`}
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default RoadmapView;
