import React, { useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAiKey } from '../../context/AiKeyContext';
import { useToast } from '../../context/ToastContext';
import {
  extractExactGeminiApiErrorMessage,
  GEMINI_MODEL,
  testGeminiApiKey,
  validateGeminiApiKey,
} from '../../services/aiService';

interface GeminiApiKeySectionProps {
  /** Compact mode when rendered inside the quick BYOK modal */
  compact?: boolean;
  /** Optional callback triggered right after a valid key is saved */
  onSaved?: () => void;
}

export function GeminiApiKeySection({
  compact = false,
  onSaved,
}: GeminiApiKeySectionProps) {
  const inputId = useId();
  const { apiKey, hasApiKey, maskedApiKey, saveKey, clearKey } = useAiKey();
  const toast = useToast();

  const [draftKey, setDraftKey] = useState(apiKey ?? '');
  const [revealKey, setRevealKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey ?? '');
  }, [apiKey]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const result = saveKey(draftKey);
    if (!result.valid) {
      setError(result.error);
      toast.error(result.error);
      return;
    }

    setDraftKey(result.key);
    setSuccessMessage('Klucz Gemini API został zapisany lokalnie w przeglądarce.');
    toast.success('Zapisano klucz Gemini API', `Aktywny model: ${GEMINI_MODEL}`);
    if (onSaved) {
      onSaved();
    }
  };

  const handleTestAndSave = async () => {
    setError(null);
    setSuccessMessage(null);

    const validation = validateGeminiApiKey(draftKey);
    if (!validation.valid) {
      setError(validation.error);
      toast.error(validation.error);
      return;
    }

    setTesting(true);
    try {
      await testGeminiApiKey(validation.key);
      const saved = saveKey(validation.key);
      if (!saved.valid) {
        setError(saved.error);
        toast.error(saved.error);
        return;
      }
      setDraftKey(saved.key);
      setSuccessMessage(
        `Połączenie z modelem ${GEMINI_MODEL} działa! Klucz został zapisany.`
      );
      toast.success('Klucz Gemini API zweryfikowany i zapisany', GEMINI_MODEL);
      if (onSaved) {
        onSaved();
      }
    } catch (err) {
      const exactMsg = extractExactGeminiApiErrorMessage(err);
      setError(exactMsg);
      toast.error('Błąd odpowiedzi API Gemini', exactMsg);
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    clearKey();
    setDraftKey('');
    setRevealKey(false);
    setError(null);
    setSuccessMessage('Usunięto klucz Gemini API z pamięci tej przeglądarki.');
    toast.info('Usunięto klucz Gemini API', 'Zapis lokalny wyczyszczony');
  };

  const trimmedDraft = draftKey.trim();

  return (
    <div
      className={
        compact
          ? 'space-y-4'
          : 'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-4'
      }
    >
      {!compact && (
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h3
                id="gemini-byok-section-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Klucz Gemini AI (BYOK)
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Wszystkie funkcje AI korzystają z modelu{' '}
                <code className="font-mono text-[11px] text-[var(--text-primary)]">
                  {GEMINI_MODEL}
                </code>{' '}
                i Twojego własnego klucza.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              hasApiKey
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/35 bg-amber-500/15 text-amber-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasApiKey ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {hasApiKey ? 'Aktywny' : 'Brak klucza'}
          </span>
        </div>
      )}

      {hasApiKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">
              Zapisany klucz:{' '}
              <code className="font-mono font-semibold text-emerald-100">
                {maskedApiKey}
              </code>
            </span>
          </div>
          <span className="font-mono text-[10px] text-emerald-300/90">
            {GEMINI_MODEL}
          </span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor={inputId}
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Twój klucz Gemini API (zaczyna się od AQ. lub AIza)
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
            >
              <span>Pobierz klucz</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="relative flex items-center">
            <input
              id={inputId}
              type={revealKey ? 'text' : 'password'}
              value={draftKey}
              onChange={(e) => {
                setDraftKey(e.target.value);
                if (error) setError(null);
                if (successMessage) setSuccessMessage(null);
              }}
              placeholder="Wklej klucz zaczynający się od AQ. lub AIza..."
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-2 pl-3 pr-11 font-mono text-xs text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setRevealKey((v) => !v)}
              aria-label={revealKey ? 'Ukryj klucz API' : 'Pokaż klucz API'}
              className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/[0.05] hover:text-[var(--text-primary)]"
            >
              {revealKey ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={testing || !trimmedDraft}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Zapisz klucz</span>
          </button>

          <button
            type="button"
            disabled={testing || !trimmedDraft}
            onClick={() => void handleTestAndSave()}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-45"
          >
            {testing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Testowanie...</span>
              </>
            ) : (
              <>
                <FlaskConical className="h-3.5 w-3.5" />
                <span>Testuj i zapisz</span>
              </>
            )}
          </button>

          {hasApiKey && (
            <button
              type="button"
              disabled={testing}
              onClick={handleClear}
              aria-label="Usuń klucz Gemini API"
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Usuń</span>
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2.5 text-xs text-emerald-200"
          >
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}
      </form>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        <span>
          Klucz jest zapisywany wyłącznie lokalnie w tej przeglądarce (
          <code className="font-mono text-[10px] text-[var(--text-secondary)]">
            localStorage
          </code>
          ) i nigdy nie trafia do bazy Firestore ani na serwer SyncLife.
        </span>
      </p>
    </div>
  );
}
