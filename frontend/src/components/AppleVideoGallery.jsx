import React, { memo, useMemo, useState } from 'react';
import {
  Play,
  ExternalLink,
  Trash2,
  Clock,
  Sparkles,
  Map,
  Code2,
  FileText,
  Globe,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { formatDuration } from './Sidebar.jsx';

/**
 * Extract 11-character YouTube video ID from any standard YouTube URL format.
 */
export function extractYouTubeId(rawUrl = '') {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let id = null;

    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v');
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        id = parsed.pathname.split('/')[2] || null;
      }
    }

    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return id;
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

/**
 * Crisp HD Video Thumbnail Frame with graceful fallback for YouTube & non-YouTube platforms.
 */
function AppleVideoFrame({ lesson, isDarkTile }) {
  const ytId = extractYouTubeId(lesson.source_url);
  const [imgSrc, setImgSrc] = useState(
    ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null
  );
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="relative mx-auto mt-6 w-full max-w-[380px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
      <div
        className={`relative aspect-video w-full overflow-hidden rounded-2xl shadow-xl ring-1 ${
          isDarkTile
            ? 'bg-[#141413] ring-white/15 shadow-black/60'
            : 'bg-claude-obsidian ring-black/10 shadow-black/15 dark:ring-white/10'
        }`}
      >
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={lesson.video_title}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (imgSrc.includes('maxresdefault')) {
                setImgSrc(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
              } else {
                setImgFailed(true);
              }
            }}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-claude-obsidian via-[#262320] to-claude-terracotta/30 p-5 text-white">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 backdrop-blur-md">
              <Play className="h-5 w-5 translate-x-0.5 fill-white text-white" />
            </div>
            <span className="mt-2.5 text-xs font-medium tracking-wide text-white/80">
              {lesson.platform || 'Video Lesson'}
            </span>
          </div>
        )}

        {/* Subtle cinematic bottom scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />

        {/* Frosted Apple Glass Play Button */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white backdrop-blur-md shadow-lg transition-all duration-300 group-hover:scale-110 group-hover:bg-claude-terracotta/90 group-hover:border-claude-terracotta">
            <Play className="h-5 w-5 translate-x-0.5 fill-white" />
          </span>
        </div>

        {/* Bottom-right duration & language overlay */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white/95 backdrop-blur-md">
            {lesson.platform || 'Video'}
          </span>
          {lesson.duration_seconds > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-md">
              <Clock className="h-2.5 w-2.5" />
              {formatDuration(lesson.duration_seconds)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Apple-style 4-Tile Bento Showcase shown when the library is empty yet
 * (mirrors Apple.com's alternating Light / Dark / Light / Light 2-column grid).
 */
function AppleShowcaseEmptyGrid({ onFocusPaste }) {
  return (
    <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2 sm:gap-4">
      {/* Tile 1 — Light Studio (like Apple iPad tile) */}
      <div className="gpu-card animate-fade-up stagger-1 group relative flex min-h-[380px] flex-col items-center justify-between overflow-hidden rounded-[2rem] border border-claude-border/80 bg-[#F7F6F1] px-6 pb-7 pt-9 text-center shadow-sm transition-all duration-300 hover:shadow-md dark:border-claude-darkBorder dark:bg-claude-surface sm:min-h-[420px] sm:px-9 sm:pt-11">
        <div className="max-w-sm">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-claude-terracotta">
            <Map className="h-3.5 w-3.5" />
            <span>Learning Roadmap</span>
          </div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-[1.75rem]">
            Step-by-Step Clarity.
          </h3>
          <p className="mt-2 text-sm text-claude-subtext dark:text-claude-darkMuted">
            Preparation guides, core concepts, and checkable hands-on labs from any video.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onFocusPaste}
              className="rounded-full bg-claude-terracotta px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-claude-terracottaHover active:scale-95"
            >
              Paste Video URL
            </button>
          </div>
        </div>

        {/* Floating Apple-style Roadmap UI Preview */}
        <div className="mt-6 w-full max-w-[330px] rounded-2xl border border-claude-border bg-white p-4 text-left shadow-lg transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 dark:border-claude-darkBorder dark:bg-claude-elevated">
          <div className="flex items-center justify-between text-[11px] font-semibold text-claude-terracotta">
            <span>PHASE 01 • 00:00</span>
            <span className="rounded-full bg-claude-olive/15 px-2 py-0.5 text-[10px] text-claude-olive">
              Preparation Ready
            </span>
          </div>
          <p className="mt-1.5 text-sm font-semibold text-claude-ink dark:text-claude-cream">
            Core Architecture & Setup
          </p>
          <div className="mt-3 space-y-2">
            {['Install packages & workspace', 'Build reactive state module', 'Verify output & edge cases'].map(
              (step, i) => (
                <div key={step} className="flex items-center gap-2 text-xs text-claude-subtext dark:text-claude-darkMuted">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      i < 2 ? 'text-claude-olive' : 'text-claude-muted/50'
                    }`}
                  />
                  <span>{step}</span>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Tile 2 — Dramatic Obsidian Dark (like Apple Watch Series 12 tile) */}
      <div className="gpu-card animate-fade-up stagger-2 group relative flex min-h-[380px] flex-col items-center justify-between overflow-hidden rounded-[2rem] border border-white/10 bg-[#0D0D0C] px-6 pb-7 pt-9 text-center text-white shadow-sm transition-all duration-300 hover:shadow-xl sm:min-h-[420px] sm:px-9 sm:pt-11">
        <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-claude-terracotta/20 blur-3xl" />

        <div className="relative max-w-sm">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-claude-terracotta">
            <Code2 className="h-3.5 w-3.5" />
            <span>Deep Code & Solutions</span>
          </div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-[1.75rem]">
            Line-by-Line Mastery.
          </h3>
          <p className="mt-2 text-sm text-white/70">
            Runnable code examples, granular breakdowns, and common bug fixes explained clearly.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onFocusPaste}
              className="rounded-full bg-claude-terracotta px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-claude-terracottaHover active:scale-95"
            >
              Generate Now
            </button>
          </div>
        </div>

        {/* Floating Obsidian Code Terminal Showcase */}
        <div className="relative mt-6 w-full max-w-[330px] overflow-hidden rounded-2xl border border-white/15 bg-[#171614] p-4 text-left shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5">
          <div className="mb-2.5 flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
            <span className="ml-2 font-mono text-[10px] text-white/45">useLesson.js</span>
          </div>
          <pre translate="no" className="overflow-hidden font-mono text-[11px] leading-relaxed text-[#F4F3EE]/90">
            <code>{`const count = ref(0);
// Auto-tracks DOM updates
const increment = () => {
  count.value += 1;
};`}</code>
          </pre>
        </div>
      </div>

      {/* Tile 3 — Light Studio (like Apple MacBook Neo tile) */}
      <div className="gpu-card animate-fade-up stagger-3 group relative flex min-h-[360px] flex-col items-center justify-between overflow-hidden rounded-[2rem] border border-claude-border/80 bg-[#F7F6F1] px-6 pb-7 pt-9 text-center shadow-sm transition-all duration-300 hover:shadow-md dark:border-claude-darkBorder dark:bg-claude-surface sm:min-h-[390px] sm:px-9 sm:pt-11">
        <div className="max-w-sm">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-claude-blue">
            <FileText className="h-3.5 w-3.5" />
            <span>Study Handbook</span>
          </div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-[1.75rem]">
            Export-Ready Notes.
          </h3>
          <p className="mt-2 text-sm text-claude-subtext dark:text-claude-darkMuted">
            Full Markdown handbooks with glossaries, architecture diagrams, and self-check quizzes.
          </p>
        </div>

        <div className="mt-6 grid w-full max-w-[330px] grid-cols-2 gap-2.5 text-left transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5">
          {[
            { label: 'Glossary Table', sub: '12+ Key Terms' },
            { label: 'Worked Solutions', sub: 'Real Scenarios' },
            { label: 'Bad vs Good Code', sub: 'Debug Faster' },
            { label: 'Export .md', sub: '1-Click Copy' },
          ].map((chip) => (
            <div
              key={chip.label}
              className="rounded-xl border border-claude-border bg-white px-3 py-2.5 shadow-sm dark:border-claude-darkBorder dark:bg-claude-elevated"
            >
              <p className="text-xs font-semibold text-claude-ink dark:text-claude-cream">{chip.label}</p>
              <p className="text-[11px] text-claude-muted dark:text-claude-darkMuted">{chip.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tile 4 — Warm Studio Bilingual (like Apple HomeView tile) */}
      <div className="gpu-card animate-fade-up stagger-4 group relative flex min-h-[360px] flex-col items-center justify-between overflow-hidden rounded-[2rem] border border-claude-border/80 bg-[#F7F6F1] px-6 pb-7 pt-9 text-center shadow-sm transition-all duration-300 hover:shadow-md dark:border-claude-darkBorder dark:bg-claude-surface sm:min-h-[390px] sm:px-9 sm:pt-11">
        <div className="max-w-sm">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-claude-olive">
            <Globe className="h-3.5 w-3.5" />
            <span>English + ភាសាខ្មែរ</span>
          </div>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-[1.75rem]">
            Bilingual by Design.
          </h3>
          <p className="mt-2 text-sm text-claude-subtext dark:text-claude-darkMuted">
            Crisp Poppins English paired with natural Siemreap Khmer explanations for every concept.
          </p>
        </div>

        <div className="mt-6 w-full max-w-[330px] rounded-2xl border border-claude-border bg-white p-4 text-left shadow-lg transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 dark:border-claude-darkBorder dark:bg-claude-elevated">
          <p className="text-xs leading-relaxed text-claude-ink dark:text-claude-cream">
            Reactive state updates the interface automatically whenever data changes.
          </p>
          <p
            lang="km"
            className="mt-2 border-t border-claude-border pt-2 font-khmer text-xs leading-[1.9] text-claude-subtext dark:border-claude-darkBorder dark:text-claude-darkMuted"
          >
            ខ្មែរ៖ ទិន្នន័យបែប Reactive ធ្វើបច្ចុប្បន្នភាពផ្ទាំងបង្ហាញដោយស្វ័យប្រវត្តិ នៅពេលតម្លៃផ្លាស់ប្តូរ ។
          </p>
        </div>
      </div>
    </section>
  );
}

const AppleVideoGallery = memo(function AppleVideoGallery({
  lessons = [],
  onSelectLesson,
  onDeleteLesson,
  onFocusPaste,
}) {
  const [platformFilter, setPlatformFilter] = useState('All');

  const platforms = useMemo(() => {
    const set = new Set(lessons.map((l) => l.platform || 'Video'));
    return ['All', ...Array.from(set)];
  }, [lessons]);

  const visibleLessons = useMemo(() => {
    if (platformFilter === 'All') return lessons;
    return lessons.filter((l) => (l.platform || 'Video') === platformFilter);
  }, [lessons, platformFilter]);

  if (!lessons.length) {
    return <AppleShowcaseEmptyGrid onFocusPaste={onFocusPaste} />;
  }

  return (
    <section className="space-y-4">
      {/* Apple-style Minimal Section Header + Platform Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <h3 className="text-lg font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-xl">
            Video Library
          </h3>
          <span className="rounded-full border border-claude-border bg-white px-2.5 py-0.5 text-xs font-semibold text-claude-subtext dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-darkMuted">
            {visibleLessons.length}
          </span>
        </div>

        {platforms.length > 2 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {platforms.map((platform) => (
              <button
                key={platform}
                type="button"
                onClick={() => setPlatformFilter(platform)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition active:scale-95 ${
                  platformFilter === platform
                    ? 'bg-claude-ink text-white dark:bg-claude-cream dark:text-claude-obsidian'
                    : 'border border-claude-border bg-white text-claude-subtext hover:border-claude-terracotta/40 hover:text-claude-ink dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-darkMuted dark:hover:text-claude-cream'
                }`}
              >
                {platform}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Apple.com 2-Column Alternating Light / Obsidian Dark Bento Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 sm:gap-4">
        {visibleLessons.map((lesson, idx) => {
          // Apple homepage rhythm: Tile 0 Light, Tile 1 Dark, Tile 2 Light, Tile 3 Light, Tile 4 Dark...
          const isDarkTile = idx % 4 === 1;
          const staggerClass = `stagger-${Math.min(idx + 1, 6)}`;

          return (
            <article
              key={lesson.id}
              onClick={() => onSelectLesson(lesson.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectLesson(lesson.id);
                }
              }}
              className={`gpu-card animate-fade-up cv-auto ${staggerClass} group relative flex min-h-[410px] cursor-pointer flex-col items-center justify-between overflow-hidden rounded-[2rem] border px-6 pb-6 pt-8 text-center transition-all duration-300 hover:shadow-xl sm:min-h-[450px] sm:px-8 sm:pb-8 sm:pt-10 ${
                isDarkTile
                  ? 'border-white/10 bg-[#0D0D0C] text-white shadow-md'
                  : 'border-claude-border/80 bg-[#F7F6F1] text-claude-ink shadow-sm hover:bg-white dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:hover:bg-claude-elevated/80'
              }`}
            >
              {/* Ambient studio glow on dark Apple tiles */}
              {isDarkTile && (
                <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-claude-terracotta/20 blur-3xl" />
              )}

              {/* Subtle Top-Right Delete Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteLesson(lesson.id);
                }}
                aria-label={`Delete ${lesson.video_title}`}
                title="Delete lesson"
                className={`absolute right-4 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full opacity-70 transition-all duration-200 hover:scale-105 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 ${
                  isDarkTile
                    ? 'bg-white/10 text-white/75 hover:bg-red-500/25 hover:text-red-300'
                    : 'bg-black/[0.05] text-claude-muted hover:bg-red-500/15 hover:text-red-600 dark:bg-white/10 dark:text-claude-darkMuted'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              {/* Centered Apple Editorial Header Stack */}
              <div className="relative z-10 flex max-w-md flex-col items-center">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-claude-terracotta">
                  <Sparkles className="h-3 w-3" />
                  <span>{lesson.platform || 'Video'}</span>
                  {lesson.target_language && (
                    <>
                      <span className="opacity-40">•</span>
                      <span>{lesson.target_language}</span>
                    </>
                  )}
                </div>

                <h4
                  className={`mt-2 line-clamp-2 text-xl font-semibold leading-snug tracking-tight sm:text-2xl ${
                    isDarkTile ? 'text-white' : 'text-claude-ink dark:text-claude-cream'
                  }`}
                >
                  {lesson.video_title}
                </h4>

                <p
                  className={`mt-1.5 text-xs sm:text-sm ${
                    isDarkTile ? 'text-white/65' : 'text-claude-subtext dark:text-claude-darkMuted'
                  }`}
                >
                  Interactive Roadmap & Bilingual Study Guide
                </p>

                {/* Signature Apple Dual Pill CTAs */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLesson(lesson.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-claude-terracotta px-5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-claude-terracottaHover active:scale-95"
                  >
                    <span>Study Roadmap</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>

                  <a
                    href={lesson.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-all duration-200 active:scale-95 ${
                      isDarkTile
                        ? 'border-white/25 text-white hover:border-white/50 hover:bg-white/10'
                        : 'border-claude-terracotta/45 text-claude-terracotta hover:bg-claude-terracotta/10 dark:border-claude-terracotta/50'
                    }`}
                  >
                    <span>Watch</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {/* Centered Floating Video Showcase Frame */}
              <AppleVideoFrame lesson={lesson} isDarkTile={isDarkTile} />
            </article>
          );
        })}
      </div>
    </section>
  );
});

export default AppleVideoGallery;
