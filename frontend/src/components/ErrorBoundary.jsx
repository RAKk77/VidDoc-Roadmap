import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Uncaught UI error:', error, info?.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="h-app-screen flex items-center justify-center bg-claude-cream px-5 text-claude-ink dark:bg-claude-obsidian dark:text-claude-cream">
        <div className="animate-scale-in w-full max-w-md rounded-3xl border border-claude-border bg-white p-7 text-center shadow-lg dark:border-claude-darkBorder dark:bg-claude-surface">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-claude-terracotta/15 text-claude-terracotta">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
          <p className="mt-2 text-sm text-claude-subtext dark:text-claude-darkMuted">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-claude-terracotta px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-claude-terracottaHover active:scale-[0.98]"
          >
            <RefreshCw className="h-4 w-4" />
            Reload Studio
          </button>
        </div>
      </div>
    );
  }
}

