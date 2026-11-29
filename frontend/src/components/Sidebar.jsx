import React, { memo, useMemo } from 'react';
import {
  Search,
  Trash2,
  Clock,
  Sparkles,
  X,
  Video,
  Loader2,
  Plus,
  Shield,
  LogOut,
  CalendarClock,
} from 'lucide-react';
import GmailLogo from './GmailLogo.jsx';

const PLATFORM_STYLES = {
  YouTube: 'bg-[#D97757]/12 text-[#B85636] dark:text-[#E8987B] border-[#D97757]/25',
  TikTok:
    'bg-[#141413]/8 text-[#141413] dark:bg-white/10 dark:text-[#FAF9F5] border-[#141413]/15 dark:border-white/15',
  Vimeo: 'bg-[#6A9BCC]/15 text-[#3B6C9C] dark:text-[#8DB8E2] border-[#6A9BCC]/30',
  Facebook: 'bg-[#6A9BCC]/15 text-[#3B6C9C] dark:text-[#8DB8E2] border-[#6A9BCC]/30',
};

export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDaysRemaining(expiresAt, isAdmin, t) {
  if (isAdmin || !expiresAt) return t.permanent;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return t.expiring;
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return t.daysLeft(days);
}

const Sidebar = memo(function Sidebar({
  user,
  quota,
  activeView,
  lessons,
  activeLessonId,
  searchQuery,
  isLoading,
  isOpen,
  t,
  onClose,
  onNewLesson,
  onSearchChange,
  onSelectLesson,
  onDeleteLesson,
  onToggleAdminView,
  onOpenGoogleConnect,
  onLogout,
}) {
  const filteredLessons = useMemo(
    () =>
      lessons.filter((lesson) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          (lesson.video_title || '').toLowerCase().includes(q) ||
          (lesson.platform || '').toLowerCase().includes(q) ||
          (lesson.source_url || '').toLowerCase().includes(q)
        );
      }),
    [lessons, searchQuery]
  );

  const isAdmin = user?.role === 'admin';
  const quotaPct =
    quota && !quota.isUnlimited && quota.dailyLimit > 0
      ? Math.min(100, Math.round((quota.usedToday / quota.dailyLimit) * 100))
      : 0;

  return (
    <>
      {/* Responsive Backdrop (Small & Medium Screens) */}
      <div
        className={`fixed inset-0 z-30 bg-claude-obsidian/45 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`safe-top safe-bottom fixed inset-y-0 left-0 z-40 flex w-[85vw] max-w-[310px] flex-col border-r border-claude-border bg-claude-sand/95 backdrop-blur-md transition-transform duration-300 ease-out dark:border-claude-darkBorder dark:bg-claude-surface/95 lg:static lg:w-72 lg:max-w-none lg:translate-x-0 xl:w-80 ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Editorial Brand Header */}
        <div className="flex items-center justify-between px-5 py-5">
          <button
            type="button"
            onClick={onNewLesson}
            className="group flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-claude-terracotta text-white shadow-sm transition-transform duration-300 group-hover:scale-105">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-claude-ink dark:text-claude-cream">
                VidDoc Roadmap
              </h1>
              <p className="text-[11px] text-claude-muted dark:text-claude-darkMuted">
                {t.brandSubtitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-claude-muted transition hover:bg-claude-stone hover:text-claude-ink dark:text-claude-darkMuted dark:hover:bg-claude-elevated dark:hover:text-claude-cream lg:hidden"
            aria-label="Close library"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 px-4 pb-3">
          <button
            type="button"
            onClick={onNewLesson}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-claude-border bg-white px-3.5 py-2.5 text-xs font-medium text-claude-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-claude-terracotta/50 hover:shadow dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream dark:hover:border-claude-terracotta/50"
          >
            <Plus className="h-3.5 w-3.5 text-claude-terracotta" />
            {t.newVideoLesson}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onToggleAdminView}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all duration-200 ${
                activeView === 'admin'
                  ? 'border-claude-terracotta bg-claude-terracotta text-white shadow-sm'
                  : 'border-claude-terracotta/30 bg-claude-terracotta/10 text-claude-terracotta hover:bg-claude-terracotta/20'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              {activeView === 'admin' ? t.viewingAdminPanel : t.openAdminPanel}
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchLibrary}
              className="w-full rounded-xl border border-claude-border bg-claude-cream/90 py-2 pl-9 pr-3 text-xs text-claude-ink placeholder-claude-muted outline-none transition focus:border-claude-terracotta focus:ring-2 focus:ring-claude-terracotta/15 dark:border-claude-darkBorder dark:bg-claude-obsidian/70 dark:text-claude-cream dark:placeholder-claude-darkMuted"
            />
          </div>
        </div>

        {/* Saved Lesson List */}
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="mb-2 flex items-center justify-between px-2 pt-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-claude-muted dark:text-claude-darkMuted">
              {t.saved} ({filteredLessons.length})
            </span>
            <span className="text-[10px] text-claude-muted dark:text-claude-darkMuted">
              {isAdmin ? t.permanent : t.autoDeletes7d}
            </span>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-claude-muted dark:text-claude-darkMuted">
              <Loader2 className="h-4 w-4 animate-spin text-claude-terracotta" />
              {t.loadingLibrary}
            </div>
          ) : filteredLessons.length === 0 ? (
            <div className="mx-1 rounded-2xl border border-dashed border-claude-border bg-claude-cream/60 px-4 py-8 text-center dark:border-claude-darkBorder dark:bg-claude-obsidian/40">
              <Video className="mx-auto mb-2.5 h-5 w-5 text-claude-muted dark:text-claude-darkMuted" />
              <p className="text-xs font-medium text-claude-ink dark:text-claude-cream">
                {searchQuery ? t.noMatchingLessons : t.libraryEmpty}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-claude-muted dark:text-claude-darkMuted">
                {searchQuery ? t.tryAnotherKeyword : t.pasteFirstHint}
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {filteredLessons.map((lesson) => {
                const isActive = activeView === 'workspace' && lesson.id === activeLessonId;
                const badgeClass =
                  PLATFORM_STYLES[lesson.platform] ||
                  'bg-claude-stone text-claude-subtext dark:bg-claude-elevated dark:text-claude-darkMuted border-claude-border dark:border-claude-darkBorder';

                return (
                  <li key={lesson.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectLesson(lesson.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectLesson(lesson.id);
                        }
                      }}
                      className={`group relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-3 transition-all duration-200 ${
                        isActive
                          ? 'border-claude-terracotta/45 bg-white shadow-sm dark:bg-claude-elevated'
                          : 'border-transparent hover:border-claude-border hover:bg-white/75 dark:hover:border-claude-darkBorder dark:hover:bg-claude-elevated/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-medium ${badgeClass}`}
                        >
                          {lesson.platform || 'Video'}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLesson(lesson.id);
                          }}
                          title="Delete lesson"
                          className="rounded-lg p-1 text-claude-muted opacity-100 transition hover:bg-red-500/10 hover:text-red-600 dark:text-claude-darkMuted dark:hover:text-red-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="line-clamp-2 text-xs font-medium leading-relaxed text-claude-ink dark:text-claude-cream">
                        {lesson.video_title || lesson.source_url}
                      </p>

                      <div className="flex items-center justify-between text-[10px] text-claude-muted dark:text-claude-darkMuted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDuration(lesson.duration_seconds)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-claude-subtext dark:text-claude-darkMuted">
                          <CalendarClock className="h-3 w-3" />
                          {formatDaysRemaining(lesson.expires_at, isAdmin, t)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Account & Daily Quota Footer Card */}
        {user ? (
          <div className="border-t border-claude-border bg-white/70 p-3.5 dark:border-claude-darkBorder dark:bg-claude-obsidian/60">
            {/* Daily Limit Progress */}
            {quota && (
              <div className="mb-3 rounded-xl border border-claude-border bg-claude-cream/80 px-3 py-2 dark:border-claude-darkBorder dark:bg-claude-surface">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-claude-subtext dark:text-claude-darkMuted">
                    {t.dailyUrlQuota}
                  </span>
                  {quota.isUnlimited ? (
                    <span className="font-semibold text-claude-terracotta">{t.adminUnlimited}</span>
                  ) : (
                    <span
                      className={`font-semibold ${
                        quota.remainingToday === 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-claude-ink dark:text-claude-cream'
                      }`}
                    >
                      {quota.remainingToday} / {quota.dailyLimit} {t.leftLabel}
                    </span>
                  )}
                </div>
                {!quota.isUnlimited && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-claude-stone dark:bg-claude-elevated">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        quota.remainingToday === 0 ? 'bg-red-500' : 'bg-claude-terracotta'
                      }`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-claude-border bg-white dark:border-claude-darkBorder dark:bg-claude-surface">
                    <GmailLogo className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-semibold text-claude-ink dark:text-claude-cream">
                      {user.name}
                    </p>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        isAdmin
                          ? 'bg-claude-terracotta/15 text-claude-terracotta'
                          : 'bg-claude-blue/15 text-claude-blue'
                      }`}
                    >
                      {user.role}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-claude-muted dark:text-claude-darkMuted">
                    {user.email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-claude-border bg-white text-claude-subtext transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-600 dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-darkMuted dark:hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="border-t border-claude-border bg-white/70 p-3.5 dark:border-claude-darkBorder dark:bg-claude-obsidian/60">
            <button
              type="button"
              onClick={onOpenGoogleConnect}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-claude-border bg-white px-3.5 py-2.5 text-xs font-semibold text-claude-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-claude-terracotta/50 hover:shadow dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream"
            >
              <GmailLogo className="h-4 w-4" />
              <span>{t.continueWithGoogle}</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
});

export default Sidebar;
