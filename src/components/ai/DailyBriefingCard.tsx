import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAiKey } from '../../context/AiKeyContext';
import { useToast } from '../../context/ToastContext';
import {
  GEMINI_MODEL,
  generateDailyBriefingWithGemini,
  isMissingApiKeyError,
} from '../../services/aiService';
import {
  buildDailyBriefingSnapshot,
  computeDailyBriefingFingerprint,
  readCachedDailyBriefing,
  writeCachedDailyBriefing,
  type DailyBriefingData,
  type DailyBriefingInput,
} from '../../utils/aiCommandHelpers';
import { SpotlightCard } from '../common/SpotlightCard';

interface DailyBriefingCardProps {
  input: DailyBriefingInput;
}

const MOOD_BADGE: Record<
  DailyBriefingData['mood'],
  { label: string; dotClass: string; badgeClass: string }
> = {
  great: {
    label: 'Świetny rytm',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-300',
  },
  steady: {
    label: 'Stabilny dzień',
    dotClass: 'bg-indigo-400',
    badgeClass: 'border-indigo-400/30 bg-indigo-500/12 text-indigo-300',
  },
  attention: {
    label: 'Warto zerknąć',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
  },
};

function formatGeneratedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DailyBriefingCard({ input }: DailyBriefingCardProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const toast = useToast();

  const snapshot = useMemo(() => buildDailyBriefingSnapshot(input), [input]);
  const fingerprint = useMemo(
    () => computeDailyBriefingFingerprint(input.householdId, snapshot),
    [input.householdId, snapshot]
  );

  const [briefing, setBriefing] = useState<DailyBriefingData | null>(() =>
    readCachedDailyBriefing(snapshot.dateKey, fingerprint)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState<boolean>(() =>
    Boolean(readCachedDailyBriefing(snapshot.dateKey, fingerprint))
  );

  // Track which fingerprint was already auto-fetched to avoid redundant API calls
  const fetchedFingerprintRef = useRef<string | null>(null);

  const fetchBriefing = useCallback(
    async (opts: { force?: boolean; manual?: boolean } = {}) => {
      if (!hasApiKey) return;

      if (!opts.force) {
        const cached = readCachedDailyBriefing(snapshot.dateKey, fingerprint);
        if (cached) {
          setBriefing(cached);
          setFromCache(true);
          setError(null);
          fetchedFingerprintRef.current = fingerprint;
          return;
        }
      }

      setLoading(true);
      setError(null);
      try {
        const fresh = await generateDailyBriefingWithGemini(
          snapshot,
          fingerprint
        );
        writeCachedDailyBriefing(fresh);
        setBriefing(fresh);
        setFromCache(false);
        fetchedFingerprintRef.current = fingerprint;
        if (opts.manual) {
          toast.success('Odświeżono dzienne podsumowanie AI.');
        }
      } catch (err) {
        if (isMissingApiKeyError(err)) {
          setBriefing(null);
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować podsumowania dnia.';
        setError(msg);
        if (opts.manual) {
          toast.error(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [fingerprint, hasApiKey, snapshot, toast]
  );

  // Hydrate instantly from cache when fingerprint/date changes, or generate once if key exists
  useEffect(() => {
    const cached = readCachedDailyBriefing(snapshot.dateKey, fingerprint);
    if (cached) {
      setBriefing(cached);
      setFromCache(true);
      setError(null);
      fetchedFingerprintRef.current = fingerprint;
      return;
    }

    if (!hasApiKey) {
      return;
    }

    if (fetchedFingerprintRef.current === fingerprint) {
      return;
    }

    fetchedFingerprintRef.current = fingerprint;
    void fetchBriefing({ force: true, manual: false });
  }, [fingerprint, hasApiKey, snapshot.dateKey, fetchBriefing]);

  const moodMeta = briefing ? MOOD_BADGE[briefing.mood] : null;

  return (
    <SpotlightCard
      as="section"
      aria-labelledby="ai-daily-briefing-heading"
      className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-5"
    >
      {/* Subtle refined indigo top accent hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent"
      />

      <div className="space-y-4">
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="ai-daily-briefing-heading"
                  className="text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base"
                >
                  Podsumowanie dnia AI
                </h2>
                {moodMeta && !loading && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${moodMeta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${moodMeta.dotClass}`} />
                    {moodMeta.label}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                {briefing && !loading
                  ? `${fromCache ? 'Z pamięci podręcznej' : 'Wygenerowano'} · ${formatGeneratedTime(briefing.generatedAtIso)} · ${GEMINI_MODEL}`
                  : `Podsumowanie dnia na żywo z Firestore · ${GEMINI_MODEL}`}
              </p>
            </div>
          </div>

          {hasApiKey && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchBriefing({ force: true, manual: true })}
              aria-label="Odśwież podsumowanie"
              className="inline-flex min-h-[44px] sm:min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[var(--accent)]' : ''}`}
                strokeWidth={1.75}
              />
              <span>Odśwież podsumowanie</span>
            </button>
          )}
        </div>

        {/* Body States: No Key | Loading Skeleton | Error | Populated Briefing */}
        {!hasApiKey ? (
          <div className="rounded-xl border border-[var(--accent-border)]/70 bg-[var(--bg-canvas)]/70 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Włącz codzienne podsumowanie AI dla Waszego domu
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Dodaj swój prywatny klucz Gemini API (<code className="font-mono">AQ.</code> lub{' '}
                  <code className="font-mono">AIza</code>), aby otrzymywać zwięzły plan dnia na podstawie Waszych zadań, wydatków, zakupów i celów z Firestore.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--text-muted)]">
                Klucz zapisywany wyłącznie w localStorage (BYOK).
              </span>
              <button
                type="button"
                onClick={() =>
                  openApiKeyModal({
                    reason:
                      'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić Podsumowanie dnia AI na ekranie głównym.',
                    onKeySaved: () => {
                      fetchedFingerprintRef.current = null;
                      void fetchBriefing({ force: true, manual: false });
                    },
                  })
                }
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
              >
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Dodaj klucz API</span>
              </button>
            </div>
          </div>
        ) : loading ? (
          <div
            role="status"
            aria-label="Generowanie dziennego podsumowania AI"
            className="space-y-3 py-1"
          >
            <div className="h-5 w-3/4 rounded-lg obsidian-skeleton" />
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2.5">
                <div className="h-4 w-4 shrink-0 rounded-full obsidian-skeleton" />
                <div className="h-3.5 w-full rounded-md obsidian-skeleton" />
              </div>
              <div className="flex items-center gap-2.5">
                <div className="h-4 w-4 shrink-0 rounded-full obsidian-skeleton" />
                <div className="h-3.5 w-11/12 rounded-md obsidian-skeleton" />
              </div>
              <div className="flex items-center gap-2.5">
                <div className="h-4 w-4 shrink-0 rounded-full obsidian-skeleton" />
                <div className="h-3.5 w-4/5 rounded-md obsidian-skeleton" />
              </div>
            </div>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
          >
            <span className="flex items-start gap-2 min-w-0">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => void fetchBriefing({ force: true, manual: true })}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1 font-semibold text-rose-100 hover:bg-rose-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Ponów</span>
            </button>
          </div>
        ) : briefing ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-[15px]">
              {briefing.headline}
            </p>
            <ul className="space-y-2">
              {briefing.bullets.map((bullet, idx) => (
                <li
                  key={`${idx}-${bullet.slice(0, 16)}`}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                    strokeWidth={1.75}
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </SpotlightCard>
  );
}
