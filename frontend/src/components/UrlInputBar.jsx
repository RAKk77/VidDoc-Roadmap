import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Link2,
  ArrowRight,
  Globe,
  Loader2,
  CheckCircle2,
  Menu,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Shield,
  LogOut,
  ClipboardPaste,
} from 'lucide-react';
import GmailLogo from './GmailLogo.jsx';
import ThemeToggleButton from './ThemeToggleButton.jsx';

const UrlInputBar = memo(function UrlInputBar({
  user,
  quota,
  activeView,
  isProcessing,
  processingStage,
  theme,
  t,
  hasActiveLesson = false,
  scrollContainerRef,
  onToggleTheme,
  onOpenSidebar,
  onNewLesson,
  onToggleAdminView,
  onOpenGoogleConnect,
  onLogout,
  onSubmit,
}) {
  const [url, setUrl] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('English + Khmer');
  const [mobileComposerOpen, setMobileComposerOpen] = useState(() => !hasActiveLesson);
  const inputRef = useRef(null);
  const isFocusedRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const PROCESSING_STAGES = [
    { id: 1, label: t.stage1 },
    { id: 2, label: t.stage2 },
    { id: 3, label: t.stage3 },
  ];

  const isAdmin = user?.role === 'admin';
  const isLimitReached = Boolean(user && quota && !quota.isUnlimited && quota.remainingToday <= 0);

  // Auto-hide composer on small screens when reading a lesson; show on Home screen
  useEffect(() => {
    setMobileComposerOpen(!hasActiveLesson);
  }, [hasActiveLesson]);

  // Keep composer open while processing
  useEffect(() => {
    if (isProcessing) {
      setMobileComposerOpen(true);
    }
  }, [isProcessing]);

  // Smooth auto-hide on scroll down & auto-reveal at top on small devices (< 768px)
  useEffect(() => {
    const el = scrollContainerRef?.current;
    if (!el) return undefined;

    lastScrollTopRef.current = el.scrollTop;

    const handleScroll = () => {
      if (window.innerWidth >= 768) return;
      const current = el.scrollTop;
      const delta = current - lastScrollTopRef.current;
      lastScrollTopRef.current = current;

      if (isFocusedRef.current || isProcessing) return;

      // Scroll down past threshold -> smoothly tuck Paste URL composer away
      if (current > 40 && delta > 6) {
        setMobileComposerOpen(false);
      } else if (current <= 12 && !hasActiveLesson) {
        // Back at the very top of Home -> reveal composer automatically
        setMobileComposerOpen(true);
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [scrollContainerRef, hasActiveLesson, isProcessing]);

  const handleToggleMobileComposer = () => {
    setMobileComposerOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => inputRef.current?.focus(), 180);
      }
      return next;
    });
  };

  const handleQuickPaste = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = (await navigator.clipboard.readText()).trim();
        if (text) {
          setUrl(text);
          inputRef.current?.focus();
          return;
        }
      }
    } catch {
      // Fallback to focusing input if clipboard permission is blocked
    }
    inputRef.current?.focus();
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!url.trim() || isProcessing) return;
    isFocusedRef.current = false;
    inputRef.current?.blur();
    onSubmit(url.trim(), targetLanguage);
  };

  const isMobileExpanded = mobileComposerOpen || isProcessing;

  return (
    <header className="safe-top sticky top-0 z-20 border-b border-claude-border/80 bg-claude-cream/92 backdrop-blur-lg transition-colors duration-300 dark:border-claude-darkBorder/80 dark:bg-claude-obsidian/92">
      <div className="mx-auto max-w-6xl px-3.5 py-2.5 sm:px-6 sm:py-3.5 lg:px-8">
        {/* Mobile & Tablet Sleek App Bar Row */}
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenSidebar}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-claude-border bg-white text-claude-ink shadow-sm transition active:scale-95 hover:bg-claude-sand dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:hover:bg-claude-elevated"
              aria-label="Open saved library"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onNewLesson}
              className="flex min-w-0 items-center gap-2 text-left"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-claude-terracotta text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold tracking-tight text-claude-ink dark:text-claude-cream">
                  VidDoc Roadmap
                </span>
                <span className="block truncate text-[10px] font-medium text-claude-muted dark:text-claude-darkMuted">
                  {user
                    ? quota?.isUnlimited
                      ? t.adminUnlimited
                      : `${quota?.remainingToday ?? 2}/${quota?.dailyLimit ?? 2} ${t.leftToday}`
                    : 'English • ភាសាខ្មែរ'}
                </span>
              </div>
            </button>
          </div>

          {/* Mobile Right Controls: 1-Tap Paste URL Toggle + Admin + Account + Theme */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleMobileComposer}
              aria-expanded={isMobileExpanded}
              aria-label={isMobileExpanded ? 'Hide paste URL bar' : 'Paste a video URL'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold shadow-sm transition-all duration-200 active:scale-95 md:hidden ${
                isMobileExpanded
                  ? 'border-claude-border bg-white text-claude-subtext dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-darkMuted'
                  : 'border-claude-terracotta bg-claude-terracotta text-white hover:bg-claude-terracottaHover'
              }`}
            >
              {isMobileExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Paste</span>
                </>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onToggleAdminView}
                title="Admin Panel"
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold shadow-sm transition active:scale-95 ${
                  activeView === 'admin'
                    ? 'border-claude-terracotta bg-claude-terracotta text-white'
                    : 'border-claude-terracotta/30 bg-claude-terracotta/10 text-claude-terracotta'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.adminShort}</span>
              </button>
            )}

            {!user ? (
              <button
                type="button"
                onClick={onOpenGoogleConnect}
                title="Sign in with Google Account"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-claude-border bg-white px-2.5 text-xs font-semibold text-claude-ink shadow-sm transition active:scale-95 hover:border-claude-terracotta/50 hover:bg-claude-sand dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:hover:bg-claude-elevated"
              >
                <GmailLogo className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Google</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                title={`Signed in as ${user.email} — Click to sign out`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-claude-border bg-white px-2 text-xs font-medium text-claude-ink shadow-sm transition active:scale-95 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-600 dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : (
                  <GmailLogo className="h-4 w-4 shrink-0" />
                )}
                <LogOut className="h-3.5 w-3.5 opacity-70" />
              </button>
            )}

            <ThemeToggleButton
              theme={theme}
              onToggle={onToggleTheme}
              className="h-9 w-9 rounded-xl"
            />
          </div>
        </div>

        {/* Auto-Hiding Mobile Paste URL Composer (Always open on Tablet/Desktop md+) */}
        <div
          className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:mt-2.5 md:grid-rows-[1fr] md:opacity-100 lg:mt-0 ${
            isMobileExpanded
              ? 'mt-2.5 grid-rows-[1fr] opacity-100'
              : 'pointer-events-none mt-0 grid-rows-[0fr] opacity-0 md:pointer-events-auto'
          }`}
        >
          <div className="overflow-hidden md:overflow-visible">
            <div className="flex items-center gap-2.5">
              <form
                onSubmit={handleFormSubmit}
                className="flex flex-1 flex-col gap-2 rounded-2xl border border-claude-border bg-white p-2 shadow-sm transition-all duration-200 focus-within:border-claude-terracotta/60 focus-within:ring-2 focus-within:ring-claude-terracotta/15 dark:border-claude-darkBorder dark:bg-claude-surface md:flex-row md:items-center md:gap-2 md:p-1.5"
              >
                {/* URL Input Field + 1-Tap Mobile Paste Button */}
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
                  <input
                    ref={inputRef}
                    type="url"
                    required
                    value={url}
                    onFocus={() => {
                      isFocusedRef.current = true;
                    }}
                    onBlur={() => {
                      isFocusedRef.current = false;
                    }}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={isProcessing}
                    placeholder={
                      isLimitReached
                        ? t.limitReachedPlaceholder(quota.usedToday, quota.dailyLimit)
                        : 'Paste video URL (YouTube, TikTok, Vimeo...)'
                    }
                    className="w-full truncate rounded-xl bg-claude-cream/70 py-2.5 pl-9 pr-16 text-[16px] text-claude-ink placeholder-claude-muted outline-none transition focus:bg-claude-cream dark:bg-claude-obsidian/50 dark:text-claude-cream dark:placeholder-claude-darkMuted dark:focus:bg-claude-obsidian sm:text-sm md:bg-transparent md:py-2 md:pr-8 md:dark:bg-transparent"
                  />
                  {url && !isProcessing ? (
                    <button
                      type="button"
                      onClick={() => setUrl('')}
                      aria-label="Clear URL"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-claude-muted hover:bg-claude-sand hover:text-claude-ink dark:text-claude-darkMuted dark:hover:bg-claude-elevated"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : !isProcessing ? (
                    <button
                      type="button"
                      onClick={handleQuickPaste}
                      aria-label="Paste URL from clipboard"
                      className="absolute right-1.5 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-lg border border-claude-border bg-white px-2 py-1 text-[11px] font-medium text-claude-subtext shadow-sm transition active:scale-95 hover:border-claude-terracotta/40 hover:text-claude-ink dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted md:hidden"
                    >
                      <ClipboardPaste className="h-3 w-3 text-claude-terracotta" />
                      <span>Paste</span>
                    </button>
                  ) : null}
                </div>

                <div className="hidden h-6 w-px bg-claude-border dark:bg-claude-darkBorder md:block" />

                {/* Action Row */}
                <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
                  <div className="relative">
                    <Globe className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-claude-terracotta" />
                    <select
                      value={targetLanguage}
                      onChange={(e) => setTargetLanguage(e.target.value)}
                      disabled={isProcessing}
                      aria-label="Target output language"
                      className="w-full appearance-none rounded-xl border border-claude-border bg-claude-sand/75 py-2.5 pl-8 pr-7 text-xs font-medium text-claude-ink outline-none transition hover:bg-claude-sand focus:border-claude-terracotta disabled:opacity-60 dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream md:w-40 md:border-transparent md:py-2"
                    >
                      <option value="English + Khmer">English + ខ្មែរ</option>
                      <option value="English">English Only</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
                  </div>

                  <button
                    type="submit"
                    disabled={isProcessing || !url.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-claude-terracotta px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-claude-terracottaHover hover:shadow active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm md:py-2"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.working}</span>
                      </>
                    ) : (
                      <>
                        <span>{t.generate}</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>

          {/* Desktop Google Account Logo Button or Connected Profile Chip */}
          {!user ? (
            <button
              type="button"
              onClick={onOpenGoogleConnect}
              title="Sign in with Google Account"
              className="hidden h-11 shrink-0 items-center gap-2 rounded-2xl border border-claude-border bg-white px-4 text-xs font-semibold text-claude-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-claude-terracotta/50 hover:bg-claude-sand/70 hover:shadow dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream dark:hover:bg-claude-elevated lg:inline-flex"
            >
              <GmailLogo className="h-4 w-4 shrink-0" />
              <span>Google</span>
            </button>
          ) : (
            <div className="hidden h-11 shrink-0 items-center gap-2 rounded-2xl border border-claude-border bg-white px-3 text-xs font-medium text-claude-ink shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream lg:inline-flex">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <GmailLogo className="h-4 w-4 shrink-0" />
              )}
              <span className="max-w-[110px] truncate font-semibold">{user.name}</span>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="rounded-lg p-1 text-claude-muted transition hover:bg-red-500/10 hover:text-red-600 dark:text-claude-darkMuted dark:hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

              {/* Desktop Animated Theme Switcher */}
              <ThemeToggleButton
                theme={theme}
                onToggle={onToggleTheme}
                className="hidden h-11 w-11 shrink-0 rounded-2xl hover:-translate-y-0.5 lg:inline-flex"
              />
            </div>
          </div>
        </div>

        {/* Smooth Multi-Stage Processing Progress Indicator */}
        {isProcessing && (
          <div className="animate-fade-in mt-3 overflow-hidden rounded-2xl border border-claude-terracotta/25 bg-white p-3.5 shadow-sm dark:bg-claude-surface">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              {PROCESSING_STAGES.map((stage, idx) => {
                const isCompleted = processingStage > stage.id;
                const isCurrent = processingStage === stage.id;

                return (
                  <React.Fragment key={stage.id}>
                    <div
                      className={`flex items-center gap-2 font-medium transition-colors duration-300 ${
                        isCompleted
                          ? 'text-claude-olive'
                          : isCurrent
                          ? 'text-claude-terracotta'
                          : 'text-claude-muted/70 dark:text-claude-darkMuted/60'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : isCurrent ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-current opacity-40" />
                      )}
                      <span>{stage.label}</span>
                    </div>
                    {idx < PROCESSING_STAGES.length - 1 && (
                      <span className="hidden text-claude-border dark:text-claude-darkBorder sm:inline">
                        →
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-claude-sand dark:bg-claude-elevated">
              <div
                className="h-full rounded-full bg-claude-terracotta transition-all duration-500 ease-out"
                style={{ width: `${Math.min(95, processingStage * 32)}%` }}
              />
              <div className="animate-shimmer absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            </div>
          </div>
        )}
      </div>
    </header>
  );
});

export default UrlInputBar;
