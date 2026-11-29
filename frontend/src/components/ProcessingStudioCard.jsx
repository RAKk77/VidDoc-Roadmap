import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Loader2, Clock, Layers, BookOpen } from 'lucide-react';

export default function ProcessingStudioCard({ processingStage = 1, t }) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
    const interval = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  const stages = [
    { id: 1, label: t.stage1, icon: Clock },
    { id: 2, label: t.stage2, icon: Layers },
    { id: 3, label: t.stage3, icon: BookOpen },
  ];

  return (
    <div className="animate-fade-up space-y-5">
      {/* Animated AI Studio Status Card */}
      <div className="relative overflow-hidden rounded-[2rem] border border-claude-terracotta/25 bg-white p-6 shadow-sm dark:border-claude-terracotta/30 dark:bg-claude-surface sm:p-8">
        <div className="animate-float-slow pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-claude-terracotta/12 blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-claude-terracotta/15 text-claude-terracotta">
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-lg">
                {t.studioBuildingTitle || 'Crafting your deep learning roadmap & study guide...'}
              </h2>
              <p className="mt-1 text-xs text-claude-subtext dark:text-claude-darkMuted sm:text-sm">
                {t.studioBuildingSubtitle ||
                  'Dual AI models are building your preparation guide, complete code examples, and worked solutions in parallel.'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-sand/80 px-3 py-1.5 font-mono text-xs font-semibold text-claude-ink dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-claude-terracotta" />
            {mins}:{secs}
          </span>
        </div>

        {/* Interactive Stage Steps */}
        <div className="relative mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {stages.map((stage) => {
            const isDone = processingStage > stage.id;
            const isCurrent = processingStage === stage.id;
            return (
              <div
                key={stage.id}
                className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-all duration-300 ${
                  isDone
                    ? 'border-claude-olive/35 bg-claude-olive/10 text-claude-olive'
                    : isCurrent
                    ? 'border-claude-terracotta/40 bg-claude-terracotta/[0.08] text-claude-terracotta shadow-sm'
                    : 'border-claude-border/80 bg-claude-cream/60 text-claude-muted dark:border-claude-darkBorder dark:bg-claude-obsidian/50 dark:text-claude-darkMuted'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : isCurrent ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-current opacity-35" />
                )}
                <span className="text-xs font-medium leading-snug">{stage.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Smooth GPU Shimmer Skeleton Preview Cards */}
      <div className="space-y-4">
        {[1, 2].map((card) => (
          <div
            key={card}
            className="rounded-3xl border border-claude-border bg-white p-6 dark:border-claude-darkBorder dark:bg-claude-surface"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="shimmer-surface h-5 w-2/3 rounded-xl bg-claude-sand dark:bg-claude-elevated" />
              <div className="shimmer-surface h-6 w-20 rounded-xl bg-claude-sand dark:bg-claude-elevated" />
            </div>
            <div className="shimmer-surface mt-4 h-16 w-full rounded-2xl bg-claude-cream dark:bg-claude-obsidian/60" />
            <div className="mt-4 space-y-2.5">
              <div className="shimmer-surface h-3.5 w-full rounded-lg bg-claude-sand/80 dark:bg-claude-elevated/80" />
              <div className="shimmer-surface h-3.5 w-5/6 rounded-lg bg-claude-sand/80 dark:bg-claude-elevated/80" />
              <div className="shimmer-surface h-3.5 w-4/6 rounded-lg bg-claude-sand/80 dark:bg-claude-elevated/80" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

