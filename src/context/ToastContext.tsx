import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  description?: string;
}

export interface ToastApi {
  show: (variant: ToastVariant, message: string, description?: string) => string;
  success: (message: string, description?: string) => string;
  error: (message: string, description?: string) => string;
  info: (message: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastApi | undefined>(undefined);

const MAX_VISIBLE_TOASTS = 3;

const VARIANT_META: Record<
  ToastVariant,
  {
    icon: typeof CheckCircle2;
    iconClass: string;
    borderClass: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/25',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'text-rose-400',
    borderClass: 'border-rose-500/30',
  },
  info: {
    icon: Info,
    iconClass: 'text-[var(--accent)]',
    borderClass: 'border-[var(--border-strong)]',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (variant: ToastVariant, message: string, description?: string): string => {
      const cleanMessage = message.trim();
      if (!cleanMessage) return '';

      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        // Deduplicate immediate identical toast messages to avoid spam
        const filtered = prev.filter(
          (item) => !(item.message === cleanMessage && item.variant === variant)
        );
        return [...filtered, { id, variant, message: cleanMessage, description }].slice(
          -MAX_VISIBLE_TOASTS
        );
      });

      const durationMs = variant === 'error' ? 4600 : 3000;
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timersRef.current.set(id, timer);
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, description) => show('success', message, description),
      error: (message, description) => show('error', message, description),
      info: (message, description) => show('info', message, description),
      dismiss,
    }),
    [show, dismiss]
  );

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {portalTarget &&
        createPortal(
          <div
            aria-live="polite"
            aria-label="Powiadomienia o akcjach"
            className="pointer-events-none fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-[80] mx-auto flex max-w-md flex-col gap-2 md:bottom-6 md:left-auto md:right-6 md:mx-0 md:w-full md:max-w-sm"
          >
            <AnimatePresence initial={false}>
              {toasts.map((item) => {
                const meta = VARIANT_META[item.variant];
                const Icon = meta.icon;
                return (
                  <motion.div
                    key={item.id}
                    layout
                    role={item.variant === 'error' ? 'alert' : 'status'}
                    initial={{ opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`obsidian-modal pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-3 ${meta.borderClass}`}
                  >
                    <span className="obsidian-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                      <Icon
                        className={`h-4 w-4 ${meta.iconClass}`}
                        strokeWidth={1.75}
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold leading-snug text-[var(--text-primary)]">
                        {item.message}
                      </p>
                      {item.description && (
                        <p className="mt-0.5 break-words text-[11px] leading-relaxed text-[var(--text-secondary)] tabular-nums">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => dismiss(item.id)}
                      aria-label="Zamknij komunikat"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>,
          portalTarget
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast musi być używany wewnątrz ToastProvider');
  }
  return ctx;
}
