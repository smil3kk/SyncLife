import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { DAILY_BRIEFING_STORAGE_KEY } from '../../utils/aiCommandHelpers';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'global' | 'widget';
  widgetName?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

const LOCAL_CACHE_KEYS_TO_CLEAR = [
  DAILY_BRIEFING_STORAGE_KEY,
  'synclife_theme',
  'synclife_demo_mode',
];

function clearLocalUiCachesSafely(): void {
  try {
    if (typeof window !== 'undefined' && 'localStorage' in window) {
      for (const key of LOCAL_CACHE_KEYS_TO_CLEAR) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    if (typeof window !== 'undefined' && 'sessionStorage' in window) {
      window.sessionStorage.clear();
    }
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
        .catch(() => {});
    }
  } catch {
    // Ignore Cache API errors
  }
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message ? String(error.message).slice(0, 180) : null,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep structured diagnostics in console without exposing raw stack traces to users
    console.error(
      `[SyncLife ErrorBoundary:${this.props.variant ?? 'widget'}${
        this.props.widgetName ? `:${this.props.widgetName}` : ''
      }]`,
      error,
      info.componentStack
    );
  }

  private handleWidgetRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
    this.props.onReset?.();
  };

  private handleReloadApp = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleClearCacheAndReload = () => {
    clearLocalUiCachesSafely();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const variant = this.props.variant ?? 'widget';

    if (variant === 'global') {
      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-5 py-10 text-[#F4F4F5]"
        >
          <div className="obsidian-card w-full max-w-md rounded-3xl p-6 text-center space-y-5 shadow-2xl shadow-black/70">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/30 bg-rose-500/12 text-rose-300">
              <AlertTriangle className="h-7 w-7" strokeWidth={1.75} />
            </div>

            <div className="space-y-2">
              <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F5]">
                Ups, coś poszło nie tak
              </h1>
              <p className="text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
                Wystąpił nieoczekiwany błąd wyświetlania aplikacji. Wasze dane w chmurze Firestore są całkowicie bezpieczne.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReloadApp}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#6366F1] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                <span>Odśwież aplikację</span>
              </button>

              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
              >
                <RotateCcw className="h-4 w-4 text-[#A1A1AA]" strokeWidth={1.75} />
                <span>Wyczyść lokalny cache i spróbuj ponownie</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <section
        role="alert"
        className="obsidian-card flex flex-col items-center justify-center rounded-2xl border border-rose-500/25 p-5 text-center space-y-3"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/12 text-rose-300">
          <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
        </span>

        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {this.props.widgetName
              ? `Nie udało się załadować sekcji „${this.props.widgetName}”`
              : 'Nie udało się załadować tego widżetu'}
          </h3>
          <p className="max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
            Pozostałe moduły SyncLife działają normalnie. Możesz spróbować ponownie jednym kliknięciem.
          </p>
        </div>

        <button
          type="button"
          onClick={this.handleWidgetRetry}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Spróbuj ponownie</span>
        </button>
      </section>
    );
  }
}
