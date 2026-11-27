import { detectInitialUiLang } from '../i18n/translations.js';

export const PROGRESS_STORAGE_KEY = 'viddoc_roadmap_progress_v1';
export const THEME_STORAGE_KEY = 'viddoc_roadmap_theme_v2';

function loadStoredProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function loadStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export const initialLessonState = {
  // Authentication & Role State
  authStatus: 'checking', // 'checking' | 'authenticated' | 'unauthenticated'
  authError: null,
  user: null,
  quota: null,
  activeView: 'workspace', // 'workspace' | 'admin'

  // Lesson Workspace State
  lessons: [],
  activeLesson: null,
  activeTab: 'roadmap', // 'roadmap' | 'docs'
  searchQuery: '',
  isLoadingHistory: false,
  isLoadingLesson: false,
  isProcessing: false,
  processingStage: 0,
  error: null,
  notice: null,
  completedItems: loadStoredProgress(),
  theme: loadStoredTheme(),
  uiLang: detectInitialUiLang(),
  sidebarOpen: false,
};

export const ACTION_TYPES = {
  AUTH_SUCCESS: 'AUTH_SUCCESS',
  AUTH_LOGOUT: 'AUTH_LOGOUT',
  UPDATE_QUOTA: 'UPDATE_QUOTA',
  SET_ACTIVE_VIEW: 'SET_ACTIVE_VIEW',
  SET_LOADING_HISTORY: 'SET_LOADING_HISTORY',
  SET_LESSONS: 'SET_LESSONS',
  SET_LOADING_LESSON: 'SET_LOADING_LESSON',
  SET_ACTIVE_LESSON: 'SET_ACTIVE_LESSON',
  CLEAR_ACTIVE_LESSON: 'CLEAR_ACTIVE_LESSON',
  START_PROCESSING: 'START_PROCESSING',
  SET_PROCESSING_STAGE: 'SET_PROCESSING_STAGE',
  PROCESS_SUCCESS: 'PROCESS_SUCCESS',
  PROCESS_ERROR: 'PROCESS_ERROR',
  DELETE_LESSON_SUCCESS: 'DELETE_LESSON_SUCCESS',
  SET_ACTIVE_TAB: 'SET_ACTIVE_TAB',
  SET_SEARCH_QUERY: 'SET_SEARCH_QUERY',
  TOGGLE_ACTION_ITEM: 'TOGGLE_ACTION_ITEM',
  RESET_LESSON_PROGRESS: 'RESET_LESSON_PROGRESS',
  SET_ERROR: 'SET_ERROR',
  CLEAR_FEEDBACK: 'CLEAR_FEEDBACK',
  TOGGLE_THEME: 'TOGGLE_THEME',
  TOGGLE_UI_LANG: 'TOGGLE_UI_LANG',
  SET_SIDEBAR_OPEN: 'SET_SIDEBAR_OPEN',
};

export function lessonReducer(state, action) {
  switch (action.type) {
    case ACTION_TYPES.AUTH_SUCCESS:
      return {
        ...state,
        authStatus: 'authenticated',
        authError: null,
        user: action.payload.user,
        quota: action.payload.quota || null,
        activeView: 'workspace',
        error: null,
      };

    case ACTION_TYPES.AUTH_LOGOUT:
      return {
        ...state,
        authStatus: 'unauthenticated',
        authError: action.payload?.reason || null,
        user: null,
        quota: null,
        lessons: [],
        activeLesson: null,
        activeView: 'workspace',
        isLoadingHistory: false,
        isLoadingLesson: false,
        isProcessing: false,
        processingStage: 0,
        error: null,
        notice: null,
        sidebarOpen: false,
      };

    case ACTION_TYPES.UPDATE_QUOTA:
      return {
        ...state,
        quota: action.payload,
      };

    case ACTION_TYPES.SET_ACTIVE_VIEW:
      return {
        ...state,
        activeView: action.payload,
        sidebarOpen: false,
      };

    case ACTION_TYPES.SET_LOADING_HISTORY:
      return { ...state, isLoadingHistory: action.payload };

    case ACTION_TYPES.SET_LESSONS:
      return {
        ...state,
        lessons: action.payload,
        isLoadingHistory: false,
      };

    case ACTION_TYPES.SET_LOADING_LESSON:
      return { ...state, isLoadingLesson: action.payload, error: null };

    case ACTION_TYPES.SET_ACTIVE_LESSON:
      return {
        ...state,
        activeView: 'workspace',
        activeLesson: action.payload,
        isLoadingLesson: false,
        error: null,
        notice: null,
        sidebarOpen: false,
      };

    case ACTION_TYPES.CLEAR_ACTIVE_LESSON:
      return {
        ...state,
        activeView: 'workspace',
        activeLesson: null,
        error: null,
        notice: null,
        sidebarOpen: false,
      };

    case ACTION_TYPES.START_PROCESSING:
      return {
        ...state,
        activeView: 'workspace',
        isProcessing: true,
        processingStage: 1,
        error: null,
        notice: null,
      };

    case ACTION_TYPES.SET_PROCESSING_STAGE:
      return {
        ...state,
        processingStage: action.payload,
      };

    case ACTION_TYPES.PROCESS_SUCCESS: {
      const { lesson, cached, quota } = action.payload;
      const summaryRow = {
        id: lesson.id,
        source_url: lesson.source_url,
        platform: lesson.platform,
        video_title: lesson.video_title,
        duration_seconds: lesson.duration_seconds,
        target_language: lesson.targetLanguage,
        created_at: lesson.created_at,
        expires_at: lesson.expires_at,
      };

      const filtered = state.lessons.filter((item) => item.id !== lesson.id);

      return {
        ...state,
        lessons: [summaryRow, ...filtered],
        activeLesson: lesson,
        activeView: 'workspace',
        activeTab: 'roadmap',
        quota: quota || state.quota,
        isProcessing: false,
        processingStage: 0,
        error: null,
        notice: cached
          ? 'Loaded instantly from your 7-day saved library (0 quota used).'
          : 'Generated clear explanation, roadmap, and study guide.',
      };
    }

    case ACTION_TYPES.PROCESS_ERROR:
      return {
        ...state,
        isProcessing: false,
        processingStage: 0,
        error: action.payload.message,
        quota: action.payload.quota || state.quota,
        notice: null,
      };

    case ACTION_TYPES.DELETE_LESSON_SUCCESS: {
      const deletedId = action.payload;
      const updatedLessons = state.lessons.filter((item) => item.id !== deletedId);
      const isCurrentDeleted = state.activeLesson?.id === deletedId;

      return {
        ...state,
        lessons: updatedLessons,
        activeLesson: isCurrentDeleted ? null : state.activeLesson,
      };
    }

    case ACTION_TYPES.SET_ACTIVE_TAB:
      return { ...state, activeTab: action.payload };

    case ACTION_TYPES.SET_SEARCH_QUERY:
      return { ...state, searchQuery: action.payload };

    case ACTION_TYPES.TOGGLE_ACTION_ITEM: {
      const key = action.payload;
      return {
        ...state,
        completedItems: {
          ...state.completedItems,
          [key]: !state.completedItems[key],
        },
      };
    }

    case ACTION_TYPES.RESET_LESSON_PROGRESS: {
      const prefix = `${action.payload}:`;
      const next = {};
      for (const [key, value] of Object.entries(state.completedItems)) {
        if (!key.startsWith(prefix)) {
          next[key] = value;
        }
      }
      return { ...state, completedItems: next };
    }

    case ACTION_TYPES.SET_ERROR:
      return { ...state, error: action.payload, isLoadingLesson: false, isLoadingHistory: false };

    case ACTION_TYPES.CLEAR_FEEDBACK:
      return { ...state, error: null, notice: null };

    case ACTION_TYPES.TOGGLE_THEME:
      return { ...state, theme: state.theme === 'dark' ? 'light' : 'dark' };

    case ACTION_TYPES.TOGGLE_UI_LANG:
      return { ...state, uiLang: state.uiLang === 'km' ? 'en' : 'km' };

    case ACTION_TYPES.SET_SIDEBAR_OPEN:
      return { ...state, sidebarOpen: action.payload };

    default:
      return state;
  }
}
