import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Search,
  Trash2,
  Clock,
  Shield,
  LogOut,
  Sparkles,
  Sun,
  Moon,
  Video,
  CheckCircle2,
} from 'lucide-react';
import GmailLogo from './GmailLogo.jsx';
import { formatDuration } from './Sidebar.jsx';

/**
 * Apple.com-inspired Full-Screen Curtain Dropdown Menu (for mobile & tablet viewports).
 * Features:
 * - Smooth top-down curtain glide with backdrop blur
 * - Large bold Apple-style typography with staggered entrance & right chevrons (>)
 * - Nested sub-menu navigation (`Saved Videos >` with `< Back` transition & instant search)
 * - Clean account verification & daily quota card at the bottom
 */
const AppleMenuDropdown = memo(function AppleMenuDropdown({
  isOpen,
  user,
  quota,
  activeView,
  activeTab,
  hasActiveLesson,
  lessons = [],
  activeLessonId,
  searchQuery,
  theme,
  t,
  onClose,
  onNewLesson,
  onFocusPaste,
  onSelectLesson,
  onDeleteLesson,
  onSearchChange,
  onSwitchTab,
  onToggleAdminView,
  onToggleTheme,
  onOpenGoogleConnect,
  onLogout,
}) {
  const [subView, setSubView] = useState('root'); // 'root' | 'library'

  // Reset sub-menu back to root whenever menu closes
  useEffect(() => {
    if (!isOpen) {
      const timer = setTimeout(() => setSubView('root'), 280);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (subView !== 'root') {
          setSubView('root');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, subView, onClose]);

  const filteredLessons = useMemo(() => {
    if (!searchQuery.trim()) return lessons;
    const q = searchQuery.toLowerCase();
    return lessons.filter(
      (lesson) =>
        (lesson.video_title || '').toLowerCase().includes(q) ||
        (lesson.platform || '').toLowerCase().includes(q) ||
        (lesson.source_url || '').toLowerCase().includes(q)
    );
  }, [lessons, searchQuery]);

  const isAdmin = user?.role === 'admin';
  const quotaPct =
    quota && !quota.isUnlimited && quota.dailyLimit > 0
      ? Math.min(100, Math.round((quota.usedToday / quota.dailyLimit) * 100))
      : 0;

  const menuItems = [
    {
      id: 'home',
      label: 'Video Studio',
      active: activeView === 'workspace' && !hasActiveLesson,
      hasChevron: false,
      onClick: () => {
        onNewLesson();
        onClose();
      },
    },
    {
      id: 'paste',
      label: 'Paste Video URL',
      active: false,
      hasChevron: false,
      onClick: () => {
        onClose();
        setTimeout(() => onFocusPaste?.(), 240);
      },
    },
    {
      id: 'library',
      label: 'Saved Videos',
      badge: String(lessons.length),
      active: false,
      hasChevron: true,
      onClick: () => setSubView('library'),
    },
    ...(hasActiveLesson
      ? [
          {
            id: 'roadmap',
            label: 'Learning Roadmap',
            active: activeView === 'workspace' && activeTab === 'roadmap',
            hasChevron: false,
            onClick: () => {
              onSwitchTab?.('roadmap');
              onClose();
            },
          },
          {
            id: 'docs',
            label: 'Full Study Guide',
            active: activeView === 'workspace' && activeTab === 'docs',
            hasChevron: false,
            onClick: () => {
              onSwitchTab?.('docs');
              onClose();
            },
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'admin',
            label: 'Admin Panel',
            active: activeView === 'admin',
            hasChevron: true,
            onClick: () => {
              onToggleAdminView();
              onClose();
            },
          },
        ]
      : []),
    {
      id: 'appearance',
      label: theme === 'dark' ? 'Light Mode' : 'Dark Mode',
      active: false,
      hasChevron: false,
      icon: theme === 'dark' ? Sun : Moon,
      onClick: (e) => {
        onToggleTheme(e);
      },
    },
  ];

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 lg:hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {/* Frosted Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-claude-obsidian/45 backdrop-blur-md"
      />

      {/* Full-Screen Apple Curtain Sheet gliding smoothly down from top */}
      <nav
        aria-label="Primary navigation"
        className={`safe-top safe-bottom relative flex h-full w-full flex-col bg-[#FAF9F5]/98 text-claude-ink shadow-2xl backdrop-blur-2xl transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-[#141413]/98 dark:text-claude-cream ${
          isOpen ? 'translate-y-0' : '-translate-y-6'
        }`}
      >
        {/* Minimal Apple Top Action Bar (Back on sub-view + X on right) */}
        <div className="flex h-14 shrink-0 items-center justify-between px-5 sm:px-8">
          {subView !== 'root' ? (
            <button
              type="button"
              onClick={() => setSubView('root')}
              className="inline-flex items-center gap-1 rounded-full py-1.5 pr-3 text-sm font-medium text-claude-ink/80 transition hover:text-claude-ink active:scale-95 dark:text-claude-cream/80 dark:hover:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>Menu</span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-claude-terracotta text-white shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-semibold tracking-tight text-claude-ink dark:text-claude-cream">
                VidDoc Roadmap
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-claude-ink/75 transition hover:bg-black/[0.06] hover:text-claude-ink active:scale-90 dark:text-claude-cream/75 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-6 w-6 stroke-[1.75]" />
          </button>
        </div>

        {/* Scrollable Content Area (Root Apple List OR Nested Saved Videos Sub-View) */}
        <div className="scroll-touch flex-1 overflow-y-auto px-7 pb-8 pt-4 sm:px-12">
          {subView === 'root' ? (
            <ul className="space-y-1.5">
              {menuItems.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.id}
                    style={{
                      transitionDelay: isOpen ? `${Math.min(idx * 35, 240)}ms` : '0ms',
                    }}
                    className={`transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={item.onClick}
                      className={`group flex w-full items-center justify-between rounded-2xl py-2.5 text-left transition-colors duration-150 active:scale-[0.99] ${
                        item.active
                          ? 'text-claude-terracotta'
                          : 'text-claude-ink hover:text-claude-terracotta dark:text-claude-cream dark:hover:text-claude-terracotta'
                      }`}
                    >
                      <span className="flex items-center gap-3 text-[26px] font-semibold leading-tight tracking-[-0.025em] sm:text-[28px]">
                        <span>{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-claude-sand px-2.5 py-0.5 text-xs font-semibold tracking-normal text-claude-subtext dark:bg-claude-elevated dark:text-claude-darkMuted">
                            {item.badge}
                          </span>
                        )}
                      </span>

                      {item.hasChevron ? (
                        <ChevronRight className="h-5 w-5 text-claude-muted/70 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-claude-terracotta dark:text-claude-darkMuted/70" />
                      ) : Icon ? (
                        <Icon className="h-5 w-5 text-claude-muted dark:text-claude-darkMuted" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            /* Nested Apple Sub-View: Saved Videos Library */
            <div className="animate-fade-in space-y-5">
              <div>
                <h2 className="text-[26px] font-semibold tracking-[-0.025em] text-claude-ink dark:text-claude-cream">
                  Saved Videos
                </h2>
                <p className="mt-0.5 text-xs text-claude-muted dark:text-claude-darkMuted">
                  {isAdmin ? t.permanent : t.autoDeletes7d} • {lessons.length} total
                </p>
              </div>

              {/* Search Input */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={t.searchLibrary}
                  className="w-full rounded-2xl border border-claude-border bg-white py-2.5 pl-10 pr-4 text-[16px] text-claude-ink placeholder-claude-muted outline-none transition focus:border-claude-terracotta/50 focus:ring-2 focus:ring-claude-terracotta/15 dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:placeholder-claude-darkMuted sm:text-sm"
                />
              </div>

              {filteredLessons.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-claude-border bg-white/70 px-5 py-10 text-center dark:border-claude-darkBorder dark:bg-claude-surface/60">
                  <Video className="mx-auto mb-2.5 h-6 w-6 text-claude-muted dark:text-claude-darkMuted" />
                  <p className="text-sm font-medium text-claude-ink dark:text-claude-cream">
                    {searchQuery ? t.noMatchingLessons : t.libraryEmpty}
                  </p>
                  <p className="mt-1 text-xs text-claude-muted dark:text-claude-darkMuted">
                    {searchQuery ? t.tryAnotherKeyword : t.pasteFirstHint}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {filteredLessons.map((lesson) => {
                    const isSelected = lesson.id === activeLessonId && activeView === 'workspace';
                    return (
                      <li key={lesson.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            onSelectLesson(lesson.id);
                            onClose();
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectLesson(lesson.id);
                              onClose();
                            }
                          }}
                          className={`group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-3.5 transition-all active:scale-[0.99] ${
                            isSelected
                              ? 'border-claude-terracotta/40 bg-white shadow-sm dark:bg-claude-elevated'
                              : 'border-claude-border/70 bg-white/80 hover:border-claude-terracotta/30 hover:bg-white dark:border-claude-darkBorder dark:bg-claude-surface/80 dark:hover:bg-claude-elevated'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-semibold leading-snug text-claude-ink dark:text-claude-cream">
                              {lesson.video_title}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-claude-muted dark:text-claude-darkMuted">
                              <span className="font-semibold text-claude-terracotta">
                                {lesson.platform || 'Video'}
                              </span>
                              {lesson.duration_seconds > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatDuration(lesson.duration_seconds)}
                                </span>
                              )}
                              {lesson.target_language && <span>• {lesson.target_language}</span>}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteLesson(lesson.id);
                            }}
                            aria-label={`Delete ${lesson.video_title}`}
                            className="rounded-xl p-2 text-claude-muted transition hover:bg-red-500/10 hover:text-red-600 dark:text-claude-darkMuted dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Clean Bottom Account & Daily Quota Footer Strip */}
        <div className="shrink-0 border-t border-claude-border/80 bg-claude-sand/55 px-6 py-4 dark:border-claude-darkBorder dark:bg-claude-surface/80 sm:px-12">
          {user ? (
            <div className="space-y-3">
              {/* User Info + Role Pill */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.name}
                      className="h-10 w-10 shrink-0 rounded-full border border-claude-border object-cover dark:border-claude-darkBorder"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-claude-border bg-white dark:border-claude-darkBorder dark:bg-claude-elevated">
                      <GmailLogo className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-claude-ink dark:text-claude-cream">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-claude-muted dark:text-claude-darkMuted">
                      {user.email}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    isAdmin
                      ? 'bg-claude-terracotta/15 text-claude-terracotta'
                      : 'bg-claude-blue/15 text-claude-blue'
                  }`}
                >
                  {isAdmin && <Shield className="h-3 w-3" />}
                  {isAdmin ? 'Admin' : 'Learner'}
                </span>
              </div>

              {/* Daily Quota Bar */}
              {quota && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-medium text-claude-subtext dark:text-claude-darkMuted">
                      {t.dailyUrlQuota}
                    </span>
                    <span className="font-semibold text-claude-ink dark:text-claude-cream">
                      {quota.isUnlimited
                        ? t.adminUnlimited
                        : `${quota.remainingToday} / ${quota.dailyLimit} ${t.leftLabel}`}
                    </span>
                  </div>
                  {!quota.isUnlimited && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-claude-stone dark:bg-claude-elevated">
                      <div
                        className="h-full rounded-full bg-claude-terracotta transition-all duration-500"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Dual Verified + Logout Action Row */}
              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <div className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-claude-olive/30 bg-claude-olive/10 px-3 py-2 text-xs font-semibold text-claude-olive">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Google Verified</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-500/15 active:scale-95 dark:text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.signOut}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGoogleConnect();
              }}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-claude-border bg-white px-4 py-3 text-sm font-semibold text-claude-ink shadow-sm transition hover:border-claude-terracotta/50 active:scale-[0.98] dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream"
            >
              <GmailLogo className="h-4 w-4" />
              <span>{t.continueWithGoogle}</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
});

export default AppleMenuDropdown;
