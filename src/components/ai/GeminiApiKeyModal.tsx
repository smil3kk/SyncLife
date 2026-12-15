import { useEffect } from 'react';
import { KeyRound, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAiKey } from '../../context/AiKeyContext';
import { GEMINI_MODEL } from '../../services/aiService';
import { GeminiApiKeySection } from './GeminiApiKeySection';

export function GeminiApiKeyModal() {
  const {
    isApiKeyModalOpen,
    modalReason,
    closeApiKeyModal,
    notifyModalKeySaved,
  } = useAiKey();

  useEffect(() => {
    if (!isApiKeyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeApiKeyModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isApiKeyModalOpen, closeApiKeyModal]);

  return (
    <AnimatePresence>
      {isApiKeyModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="byok-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeApiKeyModal}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-modal relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
                  <KeyRound className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="byok-modal-title"
                    className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    Dodaj klucz Gemini AI
                  </h2>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    Model <code className="font-mono">{GEMINI_MODEL}</code> · Tryb BYOK
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeApiKeyModal}
                aria-label="Zamknij okno klucza API"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3 safe-bottom">
              {modalReason && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
                  {modalReason}
                </p>
              )}

              <GeminiApiKeySection compact onSaved={notifyModalKeySaved} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
