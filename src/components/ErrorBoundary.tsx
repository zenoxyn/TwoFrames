import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Changing this value clears a caught error (e.g. when the phase changes). */
  resetKey?: string | number;
  title?: string;
  message?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

const SAVED_STORAGE_KEYS = [
  'twoframes_active_session',
  'twoframes_participant_id',
];

function clearSavedSessionStorage(): void {
  for (const storage of [safeLocalStorage(), safeSessionStorage()]) {
    if (!storage) continue;
    try {
      for (const key of SAVED_STORAGE_KEYS) storage.removeItem(key);
      // Also drop any other twoframes_* keys we may have written (except sound pref).
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith('twoframes_') && key !== 'twoframes_sound_muted') {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => storage.removeItem(key));
    } catch {
      // ignore storage failures — reload below still runs
    }
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep a console trail for debugging; never throw from the boundary.
    console.error('ErrorBoundary caught a render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      prevProps.resetKey !== undefined &&
      this.props.resetKey !== prevProps.resetKey
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleClearAndReload = (): void => {
    clearSavedSessionStorage();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('session');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore URL failures — reload is the important part
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    const title = this.props.title ?? 'Something went wrong in the booth';
    const message =
      this.props.message ??
      'The page hit unexpected data and could not finish rendering. You can try again, or clear your saved session and reload.';

    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10 animate-page-in">
        <div
          role="alert"
          className="bg-white/95 border border-[#F494AE] rounded-[24px] px-6 py-6 text-center shadow-[0_18px_40px_-26px_rgba(63,46,54,0.25)]"
        >
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#3F2E36]">
            {title}
          </h2>
          <p className="text-sm text-[#7D636F] mt-2 leading-relaxed">{message}</p>
          {this.state.error?.message ? (
            <p className="text-xs text-[#B04A68] mt-3 break-words">{this.state.error.message}</p>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="btn-cute px-5 py-2.5 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] text-sm font-semibold text-[#3F2E36] cursor-pointer"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={this.handleClearAndReload}
              className="btn-cute px-5 py-2.5 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] cursor-pointer"
            >
              Clear saved session &amp; reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
