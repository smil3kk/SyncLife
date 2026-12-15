import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Expense, UserProfile } from '../../types/synclife';
import { useToast } from '../../context/ToastContext';
import { SpotlightCard } from '../common/SpotlightCard';
import { EmptyState } from '../common/EmptyState';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { formatAnalyticsPln } from '../../utils/analyticsHelpers';
import {
  buildPolishSettlementCopyText,
  calculateMonthlyFairSplit,
  clampPartnerRatio,
  getMonthKey,
  readStoredSplitConfig,
  saveStoredSplitConfig,
  type FairSplitMode,
} from '../../utils/fairSplitHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';

interface FairSplitSettlementCardProps {
  expenses: Expense[];
  partners: UserProfile[];
}

const RATIO_PRESETS = [50, 60, 65, 70] as const;

export function FairSplitSettlementCard({
  expenses,
  partners,
}: FairSplitSettlementCardProps) {
  const toast = useToast();

  // Persisted strictly in localStorage under `synclife_split_ratio` (zero Firestore schema changes)
  const [splitConfig, setSplitConfig] = useState(() => readStoredSplitConfig());
  const [copied, setCopied] = useState(false);

  const monthKey = getMonthKey();

  const updateSplitMode = (mode: FairSplitMode) => {
    const next = { ...splitConfig, mode };
    setSplitConfig(next);
    saveStoredSplitConfig(next);
  };

  const updatePartnerAPercent = (raw: number) => {
    const next = {
      mode: 'proportional' as const,
      partnerAPercent: clampPartnerRatio(raw),
    };
    setSplitConfig(next);
    saveStoredSplitConfig(next);
  };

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

  const animatedTotalPln = useAnimatedNumber(split.totalMonthPln, 480);
  const animatedPaidA = useAnimatedNumber(split.partnerA?.paidPln ?? 0, 480);
  const animatedPaidB = useAnimatedNumber(split.partnerB?.paidPln ?? 0, 480);

  // Horizontal split bar shares (safe against division-by-zero / NaN)
  const barShares = useMemo(() => {
    const total = split.totalMonthPln;
    if (!Number.isFinite(total) || total <= 0) {
      return { pctA: 0, pctB: 0, pctUnassigned: 0 };
    }
    const rawA = split.partnerA ? (split.partnerA.paidPln / total) * 100 : 0;
    const rawB = split.partnerB ? (split.partnerB.paidPln / total) * 100 : 0;
    const rawU = (split.unassignedPaidPln / total) * 100;
    return {
      pctA: Math.max(0, Math.min(100, Math.round(rawA))),
      pctB: Math.max(0, Math.min(100, Math.round(rawB))),
      pctUnassigned: Math.max(0, Math.min(100, Math.round(rawU))),
    };
  }, [split]);

  const handleCopySummary = async () => {
    const summaryText = buildPolishSettlementCopyText(split);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      toast.success('Skopiowano podsumowanie rozliczenia do schowka.');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      toast.error('Nie udało się skopiować podsumowania.');
    }
  };

  const partnerBPercent = 100 - splitConfig.partnerAPercent;
  const sliderPct = Math.round(((splitConfig.partnerAPercent - 10) / 80) * 100);

  return (
    <SpotlightCard
      as="section"
      aria-labelledby="budget-fair-split-heading"
      className="flex flex-col justify-between rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/12 text-indigo-300">
              <Scale className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="budget-fair-split-heading"
                  className="text-sm font-semibold tracking-tight text-[#F4F4F5] sm:text-base"
                >
                  Rozliczenie miesiąca — Fair Split
                </h3>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-[#A1A1AA] tabular-nums">
                  {split.monthLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                Suma miesiąca:{' '}
                <strong className="font-mono text-[#F4F4F5]">
                  {formatAnalyticsPln(animatedTotalPln, { decimals: true })}
                </strong>{' '}
                · {formatPolishCount(split.expenseCount, PL_NOUNS.transaction)}
              </p>
            </div>
          </div>
        </div>

        {split.expenseCount === 0 ? (
          <EmptyState
            icon={Scale}
            tone="indigo"
            compact
            title={`Brak wydatków w miesiącu ${split.monthLabel}`}
            description="Dodaj pierwszy wydatek powyżej, aby zobaczyć podział kosztów na żywo i szybkie rozliczenie między partnerami."
          />
        ) : (
          <>
            {/* Horizontal Partner Split Bar */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                {split.partnerA && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#F4F4F5]">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
                    <span>{split.partnerA.firstName}</span>
                    <span className="font-mono text-[#A1A1AA]">
                      {formatAnalyticsPln(animatedPaidA, { decimals: true })} ({barShares.pctA}%)
                    </span>
                  </span>
                )}
                {split.partnerB && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#F4F4F5]">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span>{split.partnerB.firstName}</span>
                    <span className="font-mono text-[#A1A1AA]">
                      {formatAnalyticsPln(animatedPaidB, { decimals: true })} ({barShares.pctB}%)
                    </span>
                  </span>
                )}
              </div>

              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06] p-0.5 gap-1"
                role="img"
                aria-label="Poziomy pasek udziału wydatków partnerów w tym miesiącu"
              >
                {barShares.pctA > 0 && (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, barShares.pctA)}%` }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-indigo-400"
                    title={
                      split.partnerA
                        ? `${split.partnerA.firstName}: ${formatAnalyticsPln(split.partnerA.paidPln, { decimals: true })}`
                        : undefined
                    }
                  />
                )}
                {barShares.pctB > 0 && (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, barShares.pctB)}%` }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-emerald-400"
                    title={
                      split.partnerB
                        ? `${split.partnerB.firstName}: ${formatAnalyticsPln(split.partnerB.paidPln, { decimals: true })}`
                        : undefined
                    }
                  />
                )}
                {barShares.pctUnassigned > 0 && (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, barShares.pctUnassigned)}%` }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-amber-400/80"
                    title={`Wspólne / Nieprzypisane: ${formatAnalyticsPln(split.unassignedPaidPln, { decimals: true })}`}
                  />
                )}
              </div>

              {/* Legacy unassigned expenses surfaced gracefully */}
              {split.unassignedPaidPln > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/[0.08] px-3 py-1.5 text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-amber-200">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Wspólne / Nieprzypisane (
                    {formatPolishCount(split.unassignedCount, PL_NOUNS.item)})
                  </span>
                  <span className="font-mono font-semibold text-amber-100">
                    {formatAnalyticsPln(split.unassignedPaidPln, { decimals: true })}
                  </span>
                </div>
              )}
            </div>

            {/* Partner Paid Summary Tiles */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {split.partnerA && (
                <div className="rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-[#A1A1AA]">
                      {split.partnerA.firstName}
                    </span>
                    <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300 tabular-nums">
                      Udział {split.partnerA.sharePercent}%
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-[#F4F4F5] tabular-nums">
                    {formatAnalyticsPln(animatedPaidA, { decimals: true })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                    Docelowo: {formatAnalyticsPln(split.partnerA.fairTargetPln, { decimals: true })}
                  </p>
                </div>
              )}

              {split.partnerB && (
                <div className="rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-[#A1A1AA]">
                      {split.partnerB.firstName}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums">
                      Udział {split.partnerB.sharePercent}%
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-[#F4F4F5] tabular-nums">
                    {formatAnalyticsPln(animatedPaidB, { decimals: true })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                    Docelowo: {formatAnalyticsPln(split.partnerB.fairTargetPln, { decimals: true })}
                  </p>
                </div>
              )}
            </div>

            {/* Animated Segmented Toggle: Po równo (50/50) vs Proporcjonalnie */}
            <div className="space-y-3">
              <div
                role="tablist"
                aria-label="Tryb rozliczenia Fair Split"
                className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#0D0D12]/80 p-1"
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
                      className={`relative min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                        active
                          ? 'text-[#F4F4F5]'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="budget-fair-split-mode-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 36,
                          }}
                          className="absolute inset-0 rounded-lg border border-indigo-400/35 bg-indigo-500/15 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Proportional Slider (saved ONLY in localStorage `synclife_split_ratio`) */}
              <AnimatePresence initial={false}>
                {splitConfig.mode === 'proportional' &&
                  split.partnerA &&
                  split.partnerB && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#A1A1AA]">
                          <SlidersHorizontal
                            className="h-3.5 w-3.5 text-indigo-300"
                            strokeWidth={1.75}
                          />
                          <span>Proporcja podziału</span>
                        </span>
                        <span className="font-mono font-semibold text-[#F4F4F5] tabular-nums">
                          {split.partnerA.firstName} {splitConfig.partnerAPercent}% /{' '}
                          {split.partnerB.firstName} {partnerBPercent}%
                        </span>
                      </div>

                      <label
                        htmlFor="budget-fair-split-ratio-slider"
                        className="sr-only"
                      >
                        Procentowy udział dla {split.partnerA.firstName}
                      </label>
                      <input
                        id="budget-fair-split-ratio-slider"
                        type="range"
                        min={10}
                        max={90}
                        step={1}
                        value={splitConfig.partnerAPercent}
                        onChange={(e) =>
                          updatePartnerAPercent(Number(e.target.value))
                        }
                        style={
                          {
                            '--slider-pct': `${sliderPct}%`,
                            '--slider-fill': '#818cf8',
                          } as React.CSSProperties
                        }
                        className="obsidian-slider"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[10px] text-[#71717A]">
                          Zapisano lokalnie (bez zmian w Firestore)
                        </span>
                        <div className="flex items-center gap-1">
                          {RATIO_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => updatePartnerAPercent(preset)}
                              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                                splitConfig.partnerAPercent === preset
                                  ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300'
                                  : 'border-white/[0.08] bg-white/[0.03] text-[#71717A] hover:text-[#F4F4F5]'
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

      {/* Single-Line Settlement Verdict + 1-Tap Copy Button */}
      {split.expenseCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#0D0D12]/90 px-3.5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                split.settlement.status === 'even'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-indigo-500/15 text-indigo-300'
              }`}
            >
              <ArrowRightLeft className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <p className="truncate font-mono text-xs font-semibold text-[#F4F4F5] sm:text-sm tabular-nums">
              {split.settlement.label}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-indigo-400/40 hover:bg-[#1A1A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} />
                <span className="text-emerald-300">Skopiowano</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                <span>Kopiuj podsumowanie</span>
              </>
            )}
          </button>
        </div>
      )}
    </SpotlightCard>
  );
}
