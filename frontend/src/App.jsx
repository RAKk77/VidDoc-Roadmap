import React, { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  Map,
  FileText,
  ExternalLink,
  Clock,
  AlertCircle,
  CheckCircle2,
  X,
  BookMarked,
  Sparkles,
  Loader2,
  RefreshCw,
  Play,
} from 'lucide-react';
import Sidebar, { formatDuration } from './components/Sidebar.jsx';
import UrlInputBar from './components/UrlInputBar.jsx';
import RoadmapView from './components/RoadmapView.jsx';
import RichText from './components/RichText.jsx';
import Footer from './components/Footer.jsx';
import ProcessingStudioCard from './components/ProcessingStudioCard.jsx';
import AppleVideoGallery, { extractYouTubeId } from './components/AppleVideoGallery.jsx';
import AppleMenuDropdown from './components/AppleMenuDropdown.jsx';

// Lazy-load heavier secondary modules so initial page paint is fast and snappy
const DocumentationView = lazy(() => import('./components/DocumentationView.jsx'));
const GoogleConnectModal = lazy(() => import('./components/GoogleConnectModal.jsx'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard.jsx'));
import {
  lessonReducer,
  initialLessonState,
  ACTION_TYPES,
  PROGRESS_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from './reducers/lessonReducer.js';
import { translations, UI_LANG_STORAGE_KEY } from './i18n/translations.js';
import {
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  fetchAuthConfig,
  fetchCurrentUser,
  fetchLessons,
  fetchLessonById,
  processVideoUrl,
  deleteLessonById,
} from './services/api.js';

export default function App() {
  const [state, dispatch] = useReducer(lessonReducer, initialLessonState);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [showInlinePlayer, setShowInlinePlayer] = useState(false);
  const pendingSubmissionRef = useRef(null);
  const stageTimersRef = useRef([]);
  const mainScrollRef = useRef(null);

  useEffect(() => {
    setShowInlinePlayer(false);
  }, [state.activeLesson?.id]);

  const t = translations[state.uiLang] || translations.en;

  // Sync <html lang="km|en"> for native cross-browser Khmer font shaping & word-breaking
  useEffect(() => {
    document.documentElement.lang = state.uiLang === 'km' ? 'km' : 'en';
    try {
      localStorage.setItem(UI_LANG_STORAGE_KEY, state.uiLang);
    } catch {
      // ignore storage errors
    }
  }, [state.uiLang]);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    } catch {
      // ignore storage errors
    }
  }, [state.theme]);

  // Persist roadmap checklist progress to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state.completedItems));
    } catch {
      // ignore storage errors
    }
  }, [state.completedItems]);

  const handleAuthError = (err) => {
    if (err?.status === 401 || err?.code === 'ACCOUNT_DISABLED') {
      clearStoredToken();
      dispatch({
        type: ACTION_TYPES.AUTH_LOGOUT,
        payload: { reason: err.message },
      });
      setGoogleModalOpen(true);
      return true;
    }
    return false;
  };

  // Check OAuth config, Google redirect callback params, and existing session on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrateSession() {
      // Detect if real Google OAuth redirect is configured on the backend
      fetchAuthConfig()
        .then((cfg) => {
          if (!cancelled) setGoogleOAuthEnabled(Boolean(cfg?.googleOAuthEnabled));
        })
        .catch(() => {});

      // Handle callback params returned by /api/auth/google/callback
      const params = new URLSearchParams(window.location.search);
      const callbackToken = params.get('auth_token');
      const callbackError = params.get('auth_error');

      if (callbackToken || callbackError) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (callbackError) {
        clearStoredToken();
        dispatch({
          type: ACTION_TYPES.AUTH_LOGOUT,
          payload: { reason: callbackError },
        });
        setGoogleModalOpen(true);
        return;
      }

      if (callbackToken) {
        setStoredToken(callbackToken);
      }

      const token = callbackToken || getStoredToken();
      if (!token) {
        dispatch({ type: ACTION_TYPES.AUTH_LOGOUT });
        return;
      }

      try {
        const me = await fetchCurrentUser();
        if (cancelled) return;
        dispatch({
          type: ACTION_TYPES.AUTH_SUCCESS,
          payload: { user: me.user, quota: me.quota },
        });
      } catch (err) {
        if (cancelled) return;
        clearStoredToken();
        dispatch({
          type: ACTION_TYPES.AUTH_LOGOUT,
          payload: { reason: err.code === 'ACCOUNT_DISABLED' ? err.message : null },
        });
      }
    }

    hydrateSession();
    return () => {
      cancelled = true;
      stageTimersRef.current.forEach(clearTimeout);
    };
  }, []);

  // Clicking the Google logo button opens the clean Sign In modal
  const handleGoogleButtonClick = useCallback(() => {
    dispatch({ type: ACTION_TYPES.SET_SIDEBAR_OPEN, payload: false });
    setGoogleModalOpen(true);
  }, []);

  const handleCloseSidebar = useCallback(
    () => dispatch({ type: ACTION_TYPES.SET_SIDEBAR_OPEN, payload: false }),
    []
  );
  const handleOpenSidebar = useCallback(
    () => dispatch({ type: ACTION_TYPES.SET_SIDEBAR_OPEN, payload: true }),
    []
  );
  const handleNewLesson = useCallback(
    () => dispatch({ type: ACTION_TYPES.CLEAR_ACTIVE_LESSON }),
    []
  );
  const handleSearchChange = useCallback(
    (q) => dispatch({ type: ACTION_TYPES.SET_SEARCH_QUERY, payload: q }),
    []
  );
  const handleToggleTheme = useCallback((event) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyToggle = () => dispatch({ type: ACTION_TYPES.TOGGLE_THEME });

    // Smooth expanding circular reveal from the clicked theme button (Chrome/Edge/Safari)
    if (
      !prefersReducedMotion &&
      typeof document !== 'undefined' &&
      typeof document.startViewTransition === 'function'
    ) {
      const rect = event?.currentTarget?.getBoundingClientRect?.();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
      const y = rect ? rect.top + rect.height / 2 : 36;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = document.startViewTransition(() => {
        const root = document.documentElement;
        const willBeDark = !root.classList.contains('dark');
        root.classList.toggle('dark', willBeDark);
        applyToggle();
      });

      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      });
      return;
    }

    // Fallback smooth color crossfade for Firefox / older browsers
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    applyToggle();
    window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, 400);
  }, []);
  const handleToggleUiLang = useCallback(
    () => dispatch({ type: ACTION_TYPES.TOGGLE_UI_LANG }),
    []
  );
  const handleToggleItem = useCallback(
    (key) => dispatch({ type: ACTION_TYPES.TOGGLE_ACTION_ITEM, payload: key }),
    []
  );
  const handleResetProgress = useCallback(
    (id) => dispatch({ type: ACTION_TYPES.RESET_LESSON_PROGRESS, payload: id }),
    []
  );

  // Load authenticated user's saved library
  useEffect(() => {
    if (state.authStatus !== 'authenticated') return;
    let cancelled = false;

    async function loadHistory() {
      dispatch({ type: ACTION_TYPES.SET_LOADING_HISTORY, payload: true });
      try {
        const data = await fetchLessons();
        if (!cancelled) {
          dispatch({ type: ACTION_TYPES.SET_LESSONS, payload: data.lessons || [] });
        }
      } catch (err) {
        if (cancelled) return;
        if (!handleAuthError(err)) {
          dispatch({
            type: ACTION_TYPES.SET_ERROR,
            payload: `Could not load lesson library: ${err.message}`,
          });
        }
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [state.authStatus, state.user?.id]);

  const clearStageTimers = () => {
    stageTimersRef.current.forEach(clearTimeout);
    stageTimersRef.current = [];
  };

  const handleProcessVideo = async (url, targetLanguage, forceRefresh = false) => {
    // If user is not signed in yet, open Google Connect modal and resume automatically after login
    if (state.authStatus !== 'authenticated') {
      pendingSubmissionRef.current = { url, targetLanguage, forceRefresh };
      setGoogleModalOpen(true);
      return;
    }

    clearStageTimers();
    dispatch({ type: ACTION_TYPES.START_PROCESSING });

    stageTimersRef.current.push(
      setTimeout(() => {
        dispatch({ type: ACTION_TYPES.SET_PROCESSING_STAGE, payload: 2 });
      }, 1800),
      setTimeout(() => {
        dispatch({ type: ACTION_TYPES.SET_PROCESSING_STAGE, payload: 3 });
      }, 4500)
    );

    try {
      const data = await processVideoUrl(url, targetLanguage, forceRefresh);
      clearStageTimers();
      dispatch({
        type: ACTION_TYPES.PROCESS_SUCCESS,
        payload: { lesson: data.lesson, cached: data.cached, quota: data.quota },
      });
    } catch (err) {
      clearStageTimers();
      if (!handleAuthError(err)) {
        dispatch({
          type: ACTION_TYPES.PROCESS_ERROR,
          payload: {
            message: err.message || 'Failed to process video URL.',
            quota: err.quota || null,
          },
        });
      }
    }
  };

  const handleAuthSuccess = ({ token, user, quota }) => {
    setStoredToken(token);
    setGoogleModalOpen(false);
    dispatch({
      type: ACTION_TYPES.AUTH_SUCCESS,
      payload: { user, quota },
    });

    // Resume any video URL pasted right before signing in
    if (pendingSubmissionRef.current) {
      const { url, targetLanguage, forceRefresh } = pendingSubmissionRef.current;
      pendingSubmissionRef.current = null;
      setTimeout(() => {
        clearStageTimers();
        dispatch({ type: ACTION_TYPES.START_PROCESSING });
        stageTimersRef.current.push(
          setTimeout(() => dispatch({ type: ACTION_TYPES.SET_PROCESSING_STAGE, payload: 2 }), 1800),
          setTimeout(() => dispatch({ type: ACTION_TYPES.SET_PROCESSING_STAGE, payload: 3 }), 4500)
        );
        processVideoUrl(url, targetLanguage, forceRefresh)
          .then((data) => {
            clearStageTimers();
            dispatch({
              type: ACTION_TYPES.PROCESS_SUCCESS,
              payload: { lesson: data.lesson, cached: data.cached, quota: data.quota },
            });
          })
          .catch((err) => {
            clearStageTimers();
            if (!handleAuthError(err)) {
              dispatch({
                type: ACTION_TYPES.PROCESS_ERROR,
                payload: {
                  message: err.message || 'Failed to process video URL.',
                  quota: err.quota || null,
                },
              });
            }
          });
      }, 150);
    }
  };

  const handleLogout = () => {
    clearStageTimers();
    clearStoredToken();
    pendingSubmissionRef.current = null;
    dispatch({ type: ACTION_TYPES.AUTH_LOGOUT });
  };

  const handleSelectLesson = async (id) => {
    if (state.activeView === 'workspace' && state.activeLesson?.id === id) {
      dispatch({ type: ACTION_TYPES.SET_SIDEBAR_OPEN, payload: false });
      return;
    }

    dispatch({ type: ACTION_TYPES.SET_LOADING_LESSON, payload: true });
    try {
      const data = await fetchLessonById(id);
      dispatch({ type: ACTION_TYPES.SET_ACTIVE_LESSON, payload: data.lesson });
    } catch (err) {
      if (!handleAuthError(err)) {
        dispatch({ type: ACTION_TYPES.SET_ERROR, payload: err.message });
      }
    }
  };

  const handleDeleteLesson = async (id) => {
    try {
      await deleteLessonById(id);
      dispatch({ type: ACTION_TYPES.DELETE_LESSON_SUCCESS, payload: id });
    } catch (err) {
      if (!handleAuthError(err)) {
        dispatch({ type: ACTION_TYPES.SET_ERROR, payload: err.message });
      }
    }
  };

  const { activeLesson } = state;

  return (
    <div className="h-app-screen flex overflow-hidden bg-claude-cream text-claude-ink transition-colors duration-300 dark:bg-claude-obsidian dark:text-claude-cream">
      {/* Apple-Style Full-Screen Curtain Menu Dropdown (Mobile & Tablet < lg) */}
      <AppleMenuDropdown
        isOpen={state.sidebarOpen}
        user={state.user}
        quota={state.quota}
        activeView={state.activeView}
        activeTab={state.activeTab}
        hasActiveLesson={Boolean(activeLesson)}
        lessons={state.lessons}
        activeLessonId={activeLesson?.id}
        searchQuery={state.searchQuery}
        theme={state.theme}
        t={t}
        onClose={handleCloseSidebar}
        onNewLesson={handleNewLesson}
        onFocusPaste={() => {
          const toggleBtn = document.querySelector('header button[aria-label="Paste a video URL"]');
          if (toggleBtn) {
            toggleBtn.click();
          } else {
            const input = document.querySelector('header input[type="url"]');
            input?.focus();
          }
        }}
        onSelectLesson={handleSelectLesson}
        onDeleteLesson={handleDeleteLesson}
        onSearchChange={handleSearchChange}
        onSwitchTab={(tab) => {
          dispatch({ type: ACTION_TYPES.SET_ACTIVE_VIEW, payload: 'workspace' });
          dispatch({ type: ACTION_TYPES.SET_ACTIVE_TAB, payload: tab });
        }}
        onToggleAdminView={() =>
          dispatch({
            type: ACTION_TYPES.SET_ACTIVE_VIEW,
            payload: state.activeView === 'admin' ? 'workspace' : 'admin',
          })
        }
        onToggleTheme={handleToggleTheme}
        onOpenGoogleConnect={handleGoogleButtonClick}
        onLogout={handleLogout}
      />

      {/* Left Responsive Library Sidebar (Desktop lg+) */}
      <Sidebar
        user={state.user}
        quota={state.quota}
        activeView={state.activeView}
        lessons={state.lessons}
        activeLessonId={activeLesson?.id}
        searchQuery={state.searchQuery}
        isLoading={state.isLoadingHistory}
        isOpen={state.sidebarOpen}
        t={t}
        onClose={handleCloseSidebar}
        onNewLesson={handleNewLesson}
        onSearchChange={handleSearchChange}
        onSelectLesson={handleSelectLesson}
        onDeleteLesson={handleDeleteLesson}
        onToggleAdminView={() =>
          dispatch({
            type: ACTION_TYPES.SET_ACTIVE_VIEW,
            payload: state.activeView === 'admin' ? 'workspace' : 'admin',
          })
        }
        onOpenGoogleConnect={handleGoogleButtonClick}
        onLogout={handleLogout}
      />

      {/* Main Editorial Workspace */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <UrlInputBar
          user={state.user}
          quota={state.quota}
          activeView={state.activeView}
          isProcessing={state.isProcessing}
          processingStage={state.processingStage}
          theme={state.theme}
          uiLang={state.uiLang}
          t={t}
          hasActiveLesson={Boolean(activeLesson)}
          scrollContainerRef={mainScrollRef}
          onToggleTheme={handleToggleTheme}
          onToggleUiLang={handleToggleUiLang}
          onOpenSidebar={handleOpenSidebar}
          onNewLesson={handleNewLesson}
          onToggleAdminView={() =>
            dispatch({
              type: ACTION_TYPES.SET_ACTIVE_VIEW,
              payload: state.activeView === 'admin' ? 'workspace' : 'admin',
            })
          }
          onOpenGoogleConnect={handleGoogleButtonClick}
          onLogout={handleLogout}
          onSubmit={handleProcessVideo}
        />

        <main
          ref={mainScrollRef}
          className="scroll-touch safe-bottom flex flex-1 flex-col overflow-y-auto"
        >
          <div className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
            {/* Error Banner */}
            {state.error && (
              <div className="animate-scale-in flex items-start justify-between gap-3 rounded-2xl border border-red-500/25 bg-red-500/[0.08] px-4 py-3.5 text-sm text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{state.error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dispatch({ type: ACTION_TYPES.CLEAR_FEEDBACK })}
                  className="rounded-lg p-1 hover:bg-red-500/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Success Notice Banner */}
            {state.notice && (
              <div className="animate-scale-in flex items-center justify-between gap-3 rounded-2xl border border-claude-olive/30 bg-claude-olive/10 px-4 py-3 text-sm text-claude-ink dark:text-claude-cream">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-claude-olive" />
                  <span>{state.notice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dispatch({ type: ACTION_TYPES.CLEAR_FEEDBACK })}
                  className="rounded-lg p-1 hover:bg-claude-olive/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Admin Panel View (Admin role only — lazy loaded) */}
            {state.activeView === 'admin' && state.user?.role === 'admin' ? (
              <Suspense
                fallback={
                  <div className="flex items-center justify-center py-24 text-claude-muted">
                    <Loader2 className="h-6 w-6 animate-spin text-claude-terracotta" />
                  </div>
                }
              >
                <AdminDashboard
                  currentUserId={state.user.id}
                  onBackToWorkspace={() =>
                    dispatch({ type: ACTION_TYPES.SET_ACTIVE_VIEW, payload: 'workspace' })
                  }
                />
              </Suspense>
            ) : state.isLoadingLesson ? (
              <div className="animate-fade-in flex flex-col items-center justify-center py-28 text-claude-muted dark:text-claude-darkMuted">
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-claude-terracotta" />
                <p className="text-sm font-medium">{t.openingStudio}</p>
              </div>
            ) : state.isProcessing && !activeLesson ? (
              <ProcessingStudioCard processingStage={state.processingStage} t={t} />
            ) : !activeLesson ? (
              /* Clean Claude Enterprise Editorial Hero & Animated Workflow */
              <div className="space-y-7 py-3 sm:space-y-9 sm:py-6">
                <section className="animate-fade-up relative overflow-hidden rounded-[2rem] border border-claude-border bg-white px-6 py-10 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface sm:px-10 sm:py-14 lg:px-14">
                  <div className="animate-float-slow pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-claude-terracotta/10 blur-2xl" />
                  <div className="animate-float-slow pointer-events-none absolute -bottom-20 -left-14 h-48 w-48 rounded-full bg-claude-blue/10 blur-2xl" />

                  <div className="relative max-w-3xl">
                    <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-claude-border bg-claude-sand/80 px-3.5 py-1.5 text-xs font-medium text-claude-subtext dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-darkMuted">
                      <Sparkles className="h-3.5 w-3.5 text-claude-terracotta" />
                      {state.user ? t.welcomeBack(state.user.name) : t.heroEyebrow}
                    </div>

                    <h2 className="text-3xl font-semibold leading-tight tracking-tight text-claude-ink dark:text-claude-cream sm:text-4xl lg:text-[2.75rem] lg:leading-[1.2]">
                      {t.heroTitleBefore}
                      <span className="text-claude-terracotta">{t.heroTitleAccent}</span>
                      {t.heroTitleAfter}
                    </h2>

                    <p className="mt-5 max-w-2xl text-sm leading-relaxed text-claude-subtext dark:text-claude-darkMuted sm:text-base">
                      {t.heroDescription}
                    </p>

                    {/* Clean Animated 3-Step Visual Strip */}
                    <div className="mt-8 grid grid-cols-1 gap-3 border-t border-claude-border/70 pt-6 dark:border-claude-darkBorder/70 sm:grid-cols-3">
                      {[
                        {
                          step: '01',
                          title: state.uiLang === 'km' ? 'បិទភ្ជាប់តំណវីដេអូ' : 'Paste Video URL',
                          sub: 'YouTube · TikTok · Vimeo · FB',
                        },
                        {
                          step: '02',
                          title: state.uiLang === 'km' ? 'AI បកស្រាយងាយយល់' : 'AI Interprets Clearly',
                          sub: state.uiLang === 'km' ? 'អង់គ្លេស និង ភាសាខ្មែរ' : 'English & Natural Khmer',
                        },
                        {
                          step: '03',
                          title: state.uiLang === 'km' ? 'សិក្សាតាមផែនទី' : 'Learn & Track Steps',
                          sub: state.uiLang === 'km' ? 'ផែនទី + ឯកសារ Markdown' : 'Roadmap + Markdown Guide',
                        },
                      ].map((item, idx) => (
                        <div
                          key={item.step}
                          className={`animate-fade-up stagger-${idx + 1} flex items-center gap-3 rounded-2xl bg-claude-cream/80 px-3.5 py-3 transition-transform duration-200 hover:-translate-y-0.5 dark:bg-claude-obsidian/55`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-claude-terracotta/12 font-mono text-xs font-bold text-claude-terracotta">
                            {item.step}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-claude-ink dark:text-claude-cream">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-claude-muted dark:text-claude-darkMuted">
                              {item.sub}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Apple-Style 2-Column Bento Video Showcase Grid */}
                <AppleVideoGallery
                  lessons={state.lessons}
                  onSelectLesson={handleSelectLesson}
                  onDeleteLesson={handleDeleteLesson}
                  onFocusPaste={() => {
                    const input = document.querySelector('header input[type="url"]');
                    if (input) {
                      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      input.focus();
                    }
                  }}
                />
              </div>
            ) : (
              /* Active Lesson Workspace */
              <div className="animate-fade-up space-y-6 pb-12">
                <section className="rounded-3xl border border-claude-border bg-white p-5 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface sm:p-7">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-claude-terracotta/12 px-2.5 py-1 font-semibold text-claude-terracotta">
                          {activeLesson.platform || 'Video'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-claude-sand px-2.5 py-1 text-claude-subtext dark:bg-claude-elevated dark:text-claude-darkMuted">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuration(activeLesson.duration_seconds)}
                        </span>
                        {activeLesson.targetLanguage && (
                          <span className="rounded-lg border border-claude-border px-2.5 py-1 font-medium text-claude-subtext dark:border-claude-darkBorder dark:text-claude-darkMuted">
                            {activeLesson.targetLanguage}
                          </span>
                        )}
                      </div>

                      <h2 className="text-xl font-semibold leading-snug tracking-tight text-claude-ink dark:text-claude-cream sm:text-2xl lg:text-3xl">
                        {activeLesson.video_title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {extractYouTubeId(activeLesson.source_url) && (
                        <button
                          type="button"
                          onClick={() => setShowInlinePlayer((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition hover:-translate-y-0.5 active:scale-95 ${
                            showInlinePlayer
                              ? 'border-claude-terracotta bg-claude-terracotta text-white shadow-sm'
                              : 'border-claude-border bg-claude-cream text-claude-ink hover:bg-claude-sand dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5" />
                          {showInlinePlayer ? 'Hide Video' : 'Play Video'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={state.isProcessing}
                        onClick={() =>
                          handleProcessVideo(
                            activeLesson.source_url,
                            activeLesson.targetLanguage || 'English + Khmer',
                            true
                          )
                        }
                        title="Re-interpret this video instantly using cached transcript"
                        className="inline-flex items-center gap-1.5 rounded-full border border-claude-terracotta/30 bg-claude-terracotta/10 px-3.5 py-2 text-xs font-medium text-claude-terracotta transition hover:-translate-y-0.5 hover:bg-claude-terracotta/20 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${state.isProcessing ? 'animate-spin' : ''}`}
                        />
                        {t.regenerate}
                      </button>

                      <a
                        href={activeLesson.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-claude-border bg-claude-cream px-3.5 py-2 text-xs font-medium text-claude-ink transition hover:-translate-y-0.5 hover:bg-claude-sand dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {t.watchOriginal}
                      </a>
                    </div>
                  </div>

                  {/* Apple-style Inline Video Stage (Click-to-play, zero overhead until opened) */}
                  {showInlinePlayer && extractYouTubeId(activeLesson.source_url) && (
                    <div className="animate-fade-up mt-5 overflow-hidden rounded-2xl border border-claude-darkBorder bg-[#0D0D0C] shadow-xl">
                      <div className="aspect-video w-full">
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${extractYouTubeId(activeLesson.source_url)}?rel=0`}
                          title={activeLesson.video_title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full"
                        />
                      </div>
                    </div>
                  )}

                  {activeLesson.summary && (
                    <RichText
                      text={activeLesson.summary}
                      className="mt-4 text-sm text-claude-subtext dark:text-claude-darkMuted sm:text-[15px]"
                    />
                  )}

                  {Array.isArray(activeLesson.prerequisites) &&
                    activeLesson.prerequisites.length > 0 && (
                      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-claude-border pt-4 dark:border-claude-darkBorder">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-claude-muted dark:text-claude-darkMuted">
                          <BookMarked className="h-3.5 w-3.5 text-claude-terracotta" />
                          {t.helpfulBackground}
                        </span>
                        {activeLesson.prerequisites.map((prereq, idx) => (
                          <span
                            key={idx}
                            className="rounded-full border border-claude-border bg-claude-sand/80 px-3 py-1 text-xs font-medium text-claude-ink dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream"
                          >
                            {prereq}
                          </span>
                        ))}
                      </div>
                    )}
                </section>

                {/* Smooth Pill Tab Navigation */}
                <div className="inline-flex w-full rounded-2xl border border-claude-border bg-claude-sand/80 p-1.5 dark:border-claude-darkBorder dark:bg-claude-surface sm:w-auto">
                  {[
                    { id: 'roadmap', label: t.tabRoadmap, icon: Map },
                    { id: 'docs', label: t.tabDocs, icon: FileText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = state.activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() =>
                          dispatch({ type: ACTION_TYPES.SET_ACTIVE_TAB, payload: tab.id })
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium transition-all duration-200 sm:flex-none sm:text-sm ${
                          isActive
                            ? 'bg-white text-claude-ink shadow-sm dark:bg-claude-elevated dark:text-claude-cream'
                            : 'text-claude-subtext hover:text-claude-ink dark:text-claude-darkMuted dark:hover:text-claude-cream'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 ${
                            isActive ? 'text-claude-terracotta' : 'opacity-70'
                          }`}
                        />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Active Tab Panel */}
                <section>
                  {state.activeTab === 'roadmap' && (
                    <RoadmapView
                      lessonId={activeLesson.id}
                      roadmap={activeLesson.roadmap}
                      completedItems={state.completedItems}
                      t={t}
                      onToggleItem={handleToggleItem}
                      onResetProgress={handleResetProgress}
                    />
                  )}

                  {state.activeTab === 'docs' && (
                    <Suspense
                      fallback={
                        <div className="flex items-center justify-center py-20 text-claude-muted">
                          <Loader2 className="h-6 w-6 animate-spin text-claude-terracotta" />
                        </div>
                      }
                    >
                      <DocumentationView
                        title={activeLesson.video_title}
                        markdown={activeLesson.documentation_md}
                        t={t}
                      />
                    </Suspense>
                  )}
                </section>
              </div>
            )}
          </div>

          <Footer t={t} uiLang={state.uiLang} />
        </main>
      </div>

      {/* Minimal Sign in with Google Modal (lazy loaded only when opened) */}
      {googleModalOpen && (
        <Suspense fallback={null}>
          <GoogleConnectModal
            isOpen={googleModalOpen}
            googleOAuthEnabled={googleOAuthEnabled}
            initialError={state.authError}
            t={t}
            onClose={() => {
              pendingSubmissionRef.current = null;
              setGoogleModalOpen(false);
            }}
            onAuthSuccess={handleAuthSuccess}
          />
        </Suspense>
      )}
    </div>
  );
}
