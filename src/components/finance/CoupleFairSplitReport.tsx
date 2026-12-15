import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Copy,
  FileDown,
  KeyRound,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Expense, UserProfile } from '../../types/synclife';
import { useAiKey } from '../../context/AiKeyContext';
import { useToast } from '../../context/ToastContext';
import {
  GEMINI_MODEL,
  generateMonthlyAuditWithGemini,
  isMissingApiKeyError,
} from '../../services/aiService';
import { formatAnalyticsPln } from '../../utils/analyticsHelpers';
import {
  buildAnonymizedMonthlyAuditPayload,
  buildPolishSettlementCopyText,
  calculateMonthlyFairSplit,
  clampPartnerRatio,
  computeMonthlyAuditFingerprint,
  getMonthKey,
  readCachedMonthlyAudit,
  readStoredSplitConfig,
  saveStoredSplitConfig,
  writeCachedMonthlyAudit,
  type FairSplitMode,
  type MonthlyAiAuditData,
} from '../../utils/fairSplitHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';
import { EmptyState } from '../common/EmptyState';
import { SpotlightCard } from '../common/SpotlightCard';
import { AiContentSkeleton } from '../common/ViewSkeleton';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

interface CoupleFairSplitReportProps {
  expenses: Expense[];
  partners: UserProfile[];
  householdName?: string;
}

const RATIO_PRESETS = [50, 60, 65, 70] as const;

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

export function CoupleFairSplitReport({
  expenses,
  partners,
  householdName = 'Wspólny dom',
}: CoupleFairSplitReportProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const toast = useToast();

  // Persisted locally under `synclife_split_ratio` (zero Firestore schema changes)
  const [splitConfig, setSplitConfig] = useState(() => readStoredSplitConfig());
  const [copiedSummary, setCopiedSummary] = useState(false);

  const monthKey = getMonthKey();

  const updateSplitMode = (mode: FairSplitMode) => {
    const next = { ...splitConfig, mode };
    setSplitConfig(next);
    saveStoredSplitConfig(next);
  };

  const updatePartnerAPercent = (rawPercent: number) => {
    const next = {
      mode: 'proportional' as const,
      partnerAPercent: clampPartnerRatio(rawPercent),
    };
    setSplitConfig(next);
    saveStoredSplitConfig(next);
  };

  // Strictly read-only aggregation over live Firestore expenses
  const split = useMemo(
    () =>
      calculateMonthlyFairSplit({
        expenses,
        partners,
        monthKey,
        mode: splitConfig.mode,
        partnerAPercent: splitConfig.partnerAPercent,
      }),
    [expenses, partners, monthKey, splitConfig.mode, splitConfig.partnerAPercent]
  );

  const animatedTotalMonthPln = useAnimatedNumber(split.totalMonthPln);
  const animatedPartnerAPaidPln = useAnimatedNumber(split.partnerA?.paidPln ?? 0);
  const animatedPartnerBPaidPln = useAnimatedNumber(split.partnerB?.paidPln ?? 0);

  // Anonymized AI Monthly Audit payload & localStorage cache
  const anonymizedPayload = useMemo(
    () => buildAnonymizedMonthlyAuditPayload(split),
    [split]
  );
  const auditFingerprint = useMemo(
    () => computeMonthlyAuditFingerprint(anonymizedPayload),
    [anonymizedPayload]
  );

  const [audit, setAudit] = useState<MonthlyAiAuditData | null>(() =>
    readCachedMonthlyAudit(monthKey, auditFingerprint)
  );
  const [auditFromCache, setAuditFromCache] = useState<boolean>(() =>
    Boolean(readCachedMonthlyAudit(monthKey, auditFingerprint))
  );
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Instant re-hydration when cached audit matches current month + expense fingerprint
  useEffect(() => {
    const cached = readCachedMonthlyAudit(monthKey, auditFingerprint);
    if (cached) {
      setAudit(cached);
      setAuditFromCache(true);
      setAuditError(null);
    } else {
      setAudit(null);
      setAuditFromCache(false);
    }
  }, [monthKey, auditFingerprint]);

  const handleGenerateAudit = useCallback(
    async (opts: { force?: boolean } = {}) => {
      if (split.expenseCount === 0) {
        toast.info('Dodaj najpierw wydatki z tego miesiąca, aby uruchomić analizę AI.');
        return;
      }

      if (!hasApiKey) {
        openApiKeyModal({
          reason:
            'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Audyt Miesiąca.',
          onKeySaved: () => {
            void handleGenerateAudit({ force: true });
          },
        });
        return;
      }

      if (!opts.force) {
        const cached = readCachedMonthlyAudit(monthKey, auditFingerprint);
        if (cached) {
          setAudit(cached);
          setAuditFromCache(true);
          setAuditError(null);
          return;
        }
      }

      setAuditLoading(true);
      setAuditError(null);
      try {
        const fresh = await generateMonthlyAuditWithGemini(
          anonymizedPayload,
          auditFingerprint
        );
        writeCachedMonthlyAudit(fresh);
        setAudit(fresh);
        setAuditFromCache(false);
        toast.success('Wygenerowano AI Audyt Miesiąca.');
      } catch (err) {
        if (isMissingApiKeyError(err)) {
          openApiKeyModal({
            reason:
              'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Audyt Miesiąca.',
            onKeySaved: () => {
              void handleGenerateAudit({ force: true });
            },
          });
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować analizy wydatków.';
        setAuditError(msg);
        toast.error(msg);
      } finally {
        setAuditLoading(false);
      }
    },
    [
      anonymizedPayload,
      auditFingerprint,
      hasApiKey,
      monthKey,
      openApiKeyModal,
      split.expenseCount,
      toast,
    ]
  );

  const handleCopySummary = async () => {
    const text = buildPolishSettlementCopyText(split);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSummary(true);
      toast.success('Skopiowano podsumowanie rozliczenia.');
      window.setTimeout(() => setCopiedSummary(false), 2400);
    } catch {
      toast.error('Nie udało się skopiować podsumowania do schowka.');
    }
  };

  const handleExportPdf = () => {
    toast.info('Otwieranie widoku wydruku / zapisu PDF...');
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  const partnerBPercent = 100 - splitConfig.partnerAPercent;
  const printDateLabel = new Date().toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  // Dedicated ink-friendly Light Print/PDF Sheet portaled into document.body (hidden on screen)
  const printSheet =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            id="synclife-monthly-pdf-report"
            className="synclife-print-sheet"
            aria-hidden="true"
          >
            <header className="synclife-print-header">
              <div>
                <p className="synclife-print-brand">SyncLife · Raport Miesięczny</p>
                <h1 className="synclife-print-title">
                  {householdName} — {split.monthLabel}
                </h1>
              </div>
              <div className="synclife-print-meta">
                <p>Wygenerowano: {printDateLabel}</p>
                <p>
                  Transakcje:{' '}
                  {formatPolishCount(split.expenseCount, PL_NOUNS.transaction)}
                </p>
              </div>
            </header>

            <section className="synclife-print-section">
              <h2>1. Rozliczenie miesiąca</h2>
              <div className="synclife-print-kpi-grid">
                <div className="synclife-print-kpi">
                  <span>Łączne wydatki miesiąca</span>
                  <strong className="tabular-nums">
                    {formatAnalyticsPln(split.totalMonthPln, { decimals: true })}
                  </strong>
                </div>
                {split.partnerA && (
                  <div className="synclife-print-kpi">
                    <span>
                      {split.partnerA.firstName} ({split.partnerA.sharePercent}%)
                    </span>
                    <strong className="tabular-nums">
                      {formatAnalyticsPln(split.partnerA.paidPln, {
                        decimals: true,
                      })}
                    </strong>
                  </div>
                )}
                {split.partnerB && (
                  <div className="synclife-print-kpi">
                    <span>
                      {split.partnerB.firstName} ({split.partnerB.sharePercent}%)
                    </span>
                    <strong className="tabular-nums">
                      {formatAnalyticsPln(split.partnerB.paidPln, {
                        decimals: true,
                      })}
                    </strong>
                  </div>
                )}
              </div>

              {split.unassignedPaidPln > 0 && (
                <p className="synclife-print-note tabular-nums">
                  Wspólne / Nieprzypisane:{' '}
                  <strong>
                    {formatAnalyticsPln(split.unassignedPaidPln, {
                      decimals: true,
                    })}
                  </strong>{' '}
                  ({formatPolishCount(split.unassignedCount, PL_NOUNS.item)})
                </p>
              )}

              <div className="synclife-print-verdict">
                <span>
                  Tryb podziału:{' '}
                  {split.mode === 'proportional' && split.partnerA && split.partnerB
                    ? `Proporcjonalnie (${split.partnerA.sharePercent}% / ${split.partnerB.sharePercent}%)`
                    : 'Po równo (50/50)'}
                </span>
                <strong className="tabular-nums">{split.settlement.label}</strong>
              </div>
            </section>

            <section className="synclife-print-section">
              <h2>2. Wydatki według kategorii</h2>
              {split.categoryBreakdown.length === 0 ? (
                <p className="synclife-print-note">
                  Brak zapisanych wydatków w miesiącu {split.monthLabel}.
                </p>
              ) : (
                <table className="synclife-print-table">
                  <thead>
                    <tr>
                      <th>Kategoria</th>
                      <th className="num">Liczba</th>
                      <th className="num">Kwota</th>
                      <th className="num">Udział</th>
                      <th className="num">Poprzedni mies.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {split.categoryBreakdown.map((row) => (
                      <tr key={row.category}>
                        <td>{row.category}</td>
                        <td className="num tabular-nums">{row.count}</td>
                        <td className="num tabular-nums">
                          {formatAnalyticsPln(row.currentPln, { decimals: true })}
                        </td>
                        <td className="num tabular-nums">{row.sharePercent}%</td>
                        <td className="num tabular-nums">
                          {row.previousPln > 0
                            ? formatAnalyticsPln(row.previousPln, {
                                decimals: true,
                              })
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {audit && (
              <section className="synclife-print-section">
                <h2>3. AI Audyt Miesiąca ({GEMINI_MODEL})</h2>
                <p className="synclife-print-headline">{audit.headline}</p>
                <ul className="synclife-print-tips">
                  {audit.tips.map((tip, idx) => (
                    <li key={`${tip.category}-${idx}`}>
                      <strong>{tip.category}:</strong> {tip.tip}{' '}
                      {tip.estimatedSavingsPln > 0 && (
                        <span className="tabular-nums">
                          (szac. oszczędność: ok.{' '}
                          {formatAnalyticsPln(tip.estimatedSavingsPln)}/mies.)
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {audit.totalEstimatedSavingsPln > 0 && (
                  <p className="synclife-print-note tabular-nums">
                    Łączny szacowany potencjał oszczędności:{' '}
                    <strong>
                      {formatAnalyticsPln(audit.totalEstimatedSavingsPln)} / mies.
                    </strong>
                  </p>
                )}
              </section>
            )}

            <footer className="synclife-print-footer">
              SyncLife — Wspólne zarządzanie domem · Wygenerowano automatycznie z danych Firestore
            </footer>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <section
        aria-labelledby="fair-split-report-heading"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* =============================================================== */}
        {/* 1. LIVE COUPLE SETTLEMENT CARD ("Rozliczenie miesiąca")         */}
        {/* =============================================================== */}
        <SpotlightCard
          as="article"
          className="flex flex-col justify-between rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-7"
        >
          <div className="space-y-4">
            {/* Header + Print PDF Button */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-indigo-400">
                  <Scale className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="fair-split-report-heading"
                      className="text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base"
                    >
                      Rozliczenie miesiąca
                    </h2>
                    <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                      {split.monthLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                    Podgląd na żywo ·{' '}
                    {formatPolishCount(split.expenseCount, PL_NOUNS.transaction)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-[44px] sm:min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                <FileDown className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                <span>Pobierz raport PDF</span>
              </button>
            </div>

            {split.expenseCount === 0 ? (
              <EmptyState
                icon={Scale}
                tone="indigo"
                compact
                title={`Brak wydatków w miesiącu ${split.monthLabel}`}
                description="Dodaj pierwsze wydatki w zakładce Budżet lub przez pasek poleceń AI, aby obliczyć sprawiedliwe rozliczenie miesiąca."
              />
            ) : (
              <>
                {/* Monthly Total + Partner Paid Breakdown */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-[var(--accent-border)]/60 bg-[var(--accent-soft)]/50 p-3.5">
                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Suma miesiąca
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                      {formatAnalyticsPln(animatedTotalMonthPln, { decimals: true })}
                    </p>
                    {split.previousMonthTotalPln > 0 && (
                      <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                        Poprz. mies.: {formatAnalyticsPln(split.previousMonthTotalPln)}
                      </p>
                    )}
                  </div>

                  {split.partnerA && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                          {split.partnerA.firstName}
                        </span>
                        <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300 tabular-nums">
                          {split.partnerA.sharePercent}%
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                        {formatAnalyticsPln(animatedPartnerAPaidPln, {
                          decimals: true,
                        })}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                        Cel: {formatAnalyticsPln(split.partnerA.fairTargetPln)}
                      </p>
                    </div>
                  )}

                  {split.partnerB && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                          {split.partnerB.firstName}
                        </span>
                        <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums">
                          {split.partnerB.sharePercent}%
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                        {formatAnalyticsPln(animatedPartnerBPaidPln, {
                          decimals: true,
                        })}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                        Cel: {formatAnalyticsPln(split.partnerB.fairTargetPln)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Legacy Unassigned Expenses Gracefully Surfaced */}
                {split.unassignedPaidPln > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/8 px-3.5 py-2 text-xs">
                    <span className="text-amber-200">
                      Wspólne / Nieprzypisane (
                      {formatPolishCount(split.unassignedCount, PL_NOUNS.item)})
                    </span>
                    <span className="font-mono font-semibold text-amber-100 tabular-nums">
                      {formatAnalyticsPln(split.unassignedPaidPln, {
                        decimals: true,
                      })}
                    </span>
                  </div>
                )}

                {/* Segmented Toggle: Po równo (50/50) vs Proporcjonalnie */}
                <div className="space-y-3">
                  <div
                    role="tablist"
                    aria-label="Tryb podziału wydatków miesiąca"
                    className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1"
                  >
                    {(
                      [
                        { id: 'equal', label: 'Po równo (50/50)' },
                        { id: 'proportional', label: 'Proporcjonalnie' },
                      ] as { id: FairSplitMode; label: string }[]
                    ).map((opt) => {
                      const active = splitConfig.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => updateSplitMode(opt.id)}
                          className={`relative min-h-[42px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                            active
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="fair-split-mode-pill"
                              transition={{
                                type: 'spring',
                                stiffness: 460,
                                damping: 36,
                              }}
                              className="absolute inset-0 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                            />
                          )}
                          <span className="relative z-10 whitespace-nowrap">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Proportional Slider Control (saved in localStorage `synclife_split_ratio`) */}
                  <AnimatePresence initial={false}>
                    {splitConfig.mode === 'proportional' &&
                      split.partnerA &&
                      split.partnerB && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                              <SlidersHorizontal
                                className="h-3.5 w-3.5 text-[var(--accent)]"
                                strokeWidth={1.75}
                              />
                              <span>Proporcja podziału</span>
                            </span>
                            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                              {split.partnerA.firstName} {splitConfig.partnerAPercent}% /{' '}
                              {split.partnerB.firstName} {partnerBPercent}%
                            </span>
                          </div>

                          <label htmlFor="fair-split-ratio-slider" className="sr-only">
                            Procentowy udział dla {split.partnerA.firstName}
                          </label>
                          <input
                            id="fair-split-ratio-slider"
                            type="range"
                            min={10}
                            max={90}
                            step={1}
                            value={splitConfig.partnerAPercent}
                            onChange={(e) =>
                              updatePartnerAPercent(Number(e.target.value))
                            }
                            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/[0.1] accent-indigo-400"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] text-[var(--text-muted)]">
                              Zapisane lokalnie w przeglądarce
                            </span>
                            <div className="flex items-center gap-1">
                              {RATIO_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => updatePartnerAPercent(preset)}
                                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                                    splitConfig.partnerAPercent === preset
                                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-subtle)] bg-white/[0.03] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {preset}/{100 - preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        </motion.div>
                      )}
                  </AnimatePresence>
                </div>
              </>
            )}
          </div>

          {/* Single-Line Settlement Verdict + Copy Button */}
          {split.expenseCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/90 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    split.settlement.status === 'even'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  }`}
                >
                  <ArrowRightLeft className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <p className="truncate text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {split.settlement.label}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-card)]"
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} />
                    <span>Skopiowano</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>Kopiuj podsumowanie</span>
                  </>
                )}
              </button>
            </div>
          )}
        </SpotlightCard>

        {/* =============================================================== */}
        {/* 2. ONE-CLICK "AI AUDYT MIESIĄCA" (gemini-4-hydrogen, anonymized) */}
        {/* =============================================================== */}
        <SpotlightCard
          as="article"
          className="relative flex flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-5"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/45 to-transparent"
          />

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    AI Audyt Miesiąca
                  </h3>
                  <p className="truncate text-[11px] text-[var(--text-muted)] tabular-nums">
                    {audit && !auditLoading
                      ? `${auditFromCache ? 'Z pamięci podręcznej' : 'Wygenerowano'} · ${formatGeneratedTime(audit.generatedAtIso)} · ${GEMINI_MODEL}`
                      : `Anonimowa analiza kategorii · ${GEMINI_MODEL}`}
                  </p>
                </div>
              </div>

              {audit && hasApiKey && (
                <button
                  type="button"
                  disabled={auditLoading}
                  onClick={() => void handleGenerateAudit({ force: true })}
                  aria-label="Odśwież analizę wydatków"
                  className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${auditLoading ? 'animate-spin text-[var(--accent)]' : ''}`}
                    strokeWidth={1.75}
                  />
                </button>
              )}
            </div>

            {!hasApiKey ? (
              <div className="rounded-xl border border-[var(--accent-border)]/65 bg-[var(--bg-canvas)]/70 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <KeyRound
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Wymagany prywatny klucz Gemini API (BYOK)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Dodaj swój klucz (<code className="font-mono">AQ.</code> lub{' '}
                      <code className="font-mono">AIza</code>), aby generować anonimową analizę wydatków i szacować miesięczne oszczędności.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openApiKeyModal({
                      reason:
                        'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Audyt Miesiąca.',
                      onKeySaved: () => {
                        if (split.expenseCount > 0) {
                          void handleGenerateAudit({ force: true });
                        }
                      },
                    })
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                >
                  <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Dodaj klucz API</span>
                </button>
              </div>
            ) : auditLoading ? (
              <AiContentSkeleton label="Gemini analizuje kategorie wydatków (bez danych osobowych)..." />
            ) : auditError ? (
              <div
                role="alert"
                className="flex flex-col gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
              >
                <span className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                    strokeWidth={1.75}
                  />
                  <span>{auditError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleGenerateAudit({ force: true })}
                  className="inline-flex min-h-[38px] w-fit items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1 font-semibold text-rose-100 hover:bg-rose-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Spróbuj ponownie</span>
                </button>
              </div>
            ) : audit ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold leading-snug text-[var(--text-primary)] sm:text-sm">
                    {audit.headline}
                  </p>
                  {audit.totalEstimatedSavingsPln > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                      <TrendingDown className="h-3 w-3" strokeWidth={1.75} />
                      Potencjał: {formatAnalyticsPln(audit.totalEstimatedSavingsPln)}/mies.
                    </span>
                  )}
                </div>

                <ul className="space-y-2">
                  {audit.tips.map((tip, idx) => (
                    <li
                      key={`${tip.category}-${idx}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                          {tip.category}
                        </span>
                        {tip.estimatedSavingsPln > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                            ~{formatAnalyticsPln(tip.estimatedSavingsPln)} / mies.
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {tip.tip}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/[0.1] bg-[var(--bg-canvas)]/60 p-4 space-y-3">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Wyślemy wyłącznie zanonimizowane sumy kategorii oraz porównanie z poprzednim miesiącem — bez nazwisk i prywatnych opisów.
                </p>
                <button
                  type="button"
                  disabled={split.expenseCount === 0}
                  onClick={() => void handleGenerateAudit({ force: false })}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-45"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                  <span>Wygeneruj AI analizę wydatków</span>
                </button>
              </div>
            )}
          </div>
        </SpotlightCard>
      </section>

      {printSheet}
    </>
  );
}
