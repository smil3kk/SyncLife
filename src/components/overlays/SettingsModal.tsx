import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Palette, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  householdName: string;
  inviteCode: string;
}

export function SettingsModal({
  open,
  onClose,
  householdName,
  inviteCode,
}: SettingsModalProps) {
  const { theme, setTheme, themes } = useTheme();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <h2
                  id="settings-modal-title"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  Ustawienia
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">{householdName}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij ustawienia"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-white/[0.05] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {/* Theme selector */}
              <section aria-labelledby="theme-section-title">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[var(--accent)]" />
                  <h3
                    id="theme-section-title"
                    className="text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Motyw aplikacji
                  </h3>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Wybierz wariant ciemnego motywu — zapisuje się automatycznie.
                </p>

                <div className="mt-3 space-y-2.5" role="radiogroup" aria-label="Motyw ciemny">
                  {themes.map((option) => {
                    const isSelected = theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setTheme(option.id)}
                        className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                          isSelected
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Mini palette preview */}
                          <div
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 p-1.5"
                            style={{ backgroundColor: option.bgHex }}
                          >
                            <div
                              className="flex h-full w-full items-end justify-end rounded-md p-1"
                              style={{ backgroundColor: option.cardHex }}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: option.accentHex }}
                              />
                            </div>
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {option.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {option.description}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Household invite code box */}
              <section
                aria-labelledby="invite-code-title"
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                  <h3
                    id="invite-code-title"
                    className="text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Kod zaproszenia do domu
                  </h3>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Udostępnij kod partnerowi, aby połączyć konta w jednym gospodarstwie (gotowe pod Firebase).
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
                  <code className="font-mono text-sm font-semibold tracking-wider text-[var(--text-primary)]">
                    {inviteCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Skopiowano</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Kopiuj kod</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            </div>

            {/* Minimalist Footer with subtle "by smil3k" watermark */}
            <footer className="border-t border-[var(--border-subtle)] px-5 py-3.5 text-center safe-bottom">
              <p className="text-xs tracking-wide text-[var(--text-primary)] opacity-45 select-none">
                SyncLife · by smil3k
              </p>
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
