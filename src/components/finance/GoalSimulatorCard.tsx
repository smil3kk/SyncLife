import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { Expense, SavingsGoal } from '../../types/synclife';
import { SpotlightCard } from '../common/SpotlightCard';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { formatAnalyticsPln } from '../../utils/analyticsHelpers';
import {
  computeGoalProjection,
  deriveGoalSimulatorBaseline,
  PL_MONTH_NOUN,
} from '../../utils/goalSimulatorHelpers';
import { formatPolishCount } from '../../utils/polishPlurals';

interface GoalSimulatorCardProps {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  savingsGoals: SavingsGoal[];
  urgentWishlistTotal?: number;
}

const CUSTOM_GOAL_ID = '__custom__';

export function GoalSimulatorCard({
  expenses,
  weeklyBudgetLimit,
  savingsGoals,
  urgentWishlistTotal = 0,
}: GoalSimulatorCardProps) {
  const uid = useId();
  const gradientId = `${uid}-plan-line`;
  const areaGradientId = `${uid}-plan-area`;
  const glowFilterId = `${uid}-plan-glow`;

  // Pick first unfinished goal by default, or custom target when no goals exist
  const defaultGoalId = useMemo(() => {
    const unfinished = savingsGoals.find((g) => {
      const target =
        g.syncWithWishlistUrgent && urgentWishlistTotal > 0
          ? urgentWishlistTotal
          : g.targetAmount;
      return g.currentAmount < target;
    });
    return unfinished?.id ?? savingsGoals[0]?.id ?? CUSTOM_GOAL_ID;
  }, [savingsGoals, urgentWishlistTotal]);

  const [selectedGoalId, setSelectedGoalId] = useState<string>(defaultGoalId);
  const [customTargetText, setCustomTargetText] = useState<string>('5000');

  // Interactive What-If sliders (100% client-side, zero Firestore writes)
  const [extraMonthlyPln, setExtraMonthlyPln] = useState<number>(300);
  const [topCategoryCutPercent, setTopCategoryCutPercent] = useState<number>(15);
  const [inspectedMonthIdx, setInspectedMonthIdx] = useState<number | null>(null);

  // Keep selectedGoalId valid if goals list updates live from Firestore
  useEffect(() => {
    if (selectedGoalId === CUSTOM_GOAL_ID) return;
    const stillExists = savingsGoals.some((g) => g.id === selectedGoalId);
    if (!stillExists) {
      setSelectedGoalId(defaultGoalId);
    }
  }, [savingsGoals, selectedGoalId, defaultGoalId]);

  const baseline = useMemo(
    () =>
      deriveGoalSimulatorBaseline({
        expenses,
        weeklyBudgetLimit,
        savingsGoals,
      }),
    [expenses, weeklyBudgetLimit, savingsGoals]
  );

  const activeGoal = useMemo(() => {
    if (selectedGoalId === CUSTOM_GOAL_ID) {
      const parsed = Number(customTargetText.replace(',', '.').replace(/\s+/g, ''));
      const safeTarget =
        Number.isFinite(parsed) && parsed >= 100
          ? Math.min(500_000, Math.round(parsed))
          : 5000;
      return {
        title: 'Własny cel symulacji',
        currentAmount: 0,
        targetAmount: safeTarget,
        isCustom: true,
      };
    }

    const found = savingsGoals.find((g) => g.id === selectedGoalId) ?? savingsGoals[0];
    if (!found) {
      return {
        title: 'Własny cel symulacji',
        currentAmount: 0,
        targetAmount: 5000,
        isCustom: true,
      };
    }

    const effectiveTarget =
      found.syncWithWishlistUrgent && urgentWishlistTotal > 0
        ? urgentWishlistTotal
        : found.targetAmount;

    return {
      title: found.title,
      currentAmount: found.currentAmount,
      targetAmount: Math.max(100, effectiveTarget),
      isCustom: false,
    };
  }, [selectedGoalId, customTargetText, savingsGoals, urgentWishlistTotal]);

  const projection = useMemo(
    () =>
      computeGoalProjection({
        targetPln: activeGoal.targetAmount,
        currentPln: activeGoal.currentAmount,
        baselineMonthlyPacePln: baseline.baselineMonthlyPacePln,
        extraMonthlyPln,
        topCategoryMonthlyPln: baseline.topCategory.monthlyPln,
        topCategoryCutPercent,
      }),
    [
      activeGoal.targetAmount,
      activeGoal.currentAmount,
      baseline.baselineMonthlyPacePln,
      baseline.topCategory.monthlyPln,
      extraMonthlyPln,
      topCategoryCutPercent,
    ]
  );

  const animatedExtraYearly = useAnimatedNumber(projection.extraYearlyPln, 450);
  const animatedNewPace = useAnimatedNumber(projection.newMonthlyPacePln, 450);

  // SVG chart coordinate system
  const svgW = 560;
  const svgH = 196;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const yMax = Math.max(100, projection.targetPln);

  const getX = (monthIdx: number) =>
    padL + (monthIdx / Math.max(1, projection.horizonMonths)) * plotW;
  const getY = (valPln: number) =>
    padT + plotH - (Math.min(yMax, Math.max(0, valPln)) / yMax) * plotH;

  const baselinePathD = useMemo(
    () =>
      projection.points
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${getX(pt.monthIndex).toFixed(1)} ${getY(pt.baselinePln).toFixed(1)}`
        )
        .join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projection.points, projection.horizonMonths, yMax]
  );

  const projectedPathD = useMemo(
    () =>
      projection.points
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${getX(pt.monthIndex).toFixed(1)} ${getY(pt.projectedPln).toFixed(1)}`
        )
        .join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projection.points, projection.horizonMonths, yMax]
  );

  const projectedAreaD = useMemo(() => {
    if (projection.points.length === 0) return '';
    const lastPt = projection.points[projection.points.length - 1];
    const baseY = (padT + plotH).toFixed(1);
    return `${projectedPathD} L ${getX(lastPt.monthIndex).toFixed(1)} ${baseY} L ${getX(0).toFixed(1)} ${baseY} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectedPathD, projection.points, projection.horizonMonths]);

  // First point where projected plan hits target (for highlight dot)
  const projectedHitPoint = useMemo(
    () =>
      projection.points.find(
        (pt) => pt.monthIndex > 0 && pt.projectedPln >= projection.targetPln
      ) ?? null,
    [projection.points, projection.targetPln]
  );

  // Choose clean X-axis tick indices (max 6 ticks)
  const xTickIndices = useMemo(() => {
    const h = projection.horizonMonths;
    const step = h <= 6 ? 1 : h <= 12 ? 2 : h <= 18 ? 3 : 4;
    const ticks: number[] = [];
    for (let m = 0; m <= h; m += step) {
      ticks.push(m);
    }
    if (ticks[ticks.length - 1] !== h) {
      ticks.push(h);
    }
    return ticks;
  }, [projection.horizonMonths]);

  const yTicks = [0, Math.round(yMax / 2), Math.round(yMax)];

  const activeInspectedPoint = useMemo(() => {
    if (inspectedMonthIdx === null) return null;
    return (
      projection.points.find((p) => p.monthIndex === inspectedMonthIdx) ?? null
    );
  }, [inspectedMonthIdx, projection.points]);

  const extraSliderPct = Math.round((extraMonthlyPln / 2000) * 100);
  const cutSliderPct = Math.round((topCategoryCutPercent / 40) * 100);
  const isModified = extraMonthlyPln !== 0 || topCategoryCutPercent !== 0;

  return (
    <SpotlightCard
      as="section"
      aria-labelledby="goal-simulator-heading"
      className="rounded-2xl p-4 sm:p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/12 text-indigo-300">
            <TrendingUp className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="goal-simulator-heading"
                className="text-sm font-semibold tracking-tight text-[#F4F4F5] sm:text-base"
              >
                Symulator celów — Co jeśli?
              </h3>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Projekcja na żywo
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#71717A]">
              Symulacja na podstawie Waszego Firestore · bez zapisywania zmian
            </p>
          </div>
        </div>

        {isModified && (
          <button
            type="button"
            onClick={() => {
              setExtraMonthlyPln(0);
              setTopCategoryCutPercent(0);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Wyzeruj</span>
          </button>
        )}
      </div>

      {/* Goal Selector Pills + Custom Target Option */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Wybierz cel do symulacji">
          {savingsGoals.map((goal) => {
            const active = selectedGoalId === goal.id;
            return (
              <button
                key={goal.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setSelectedGoalId(goal.id);
                  setInspectedMonthIdx(null);
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-indigo-400/40 bg-indigo-500/15 text-[#F4F4F5]'
                    : 'border-white/[0.08] bg-[#0D0D12]/60 text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
                }`}
              >
                <Target className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.75} />
                <span className="max-w-[160px] truncate">{goal.title}</span>
              </button>
            );
          })}

          <button
            type="button"
            role="radio"
            aria-checked={selectedGoalId === CUSTOM_GOAL_ID}
            onClick={() => {
              setSelectedGoalId(CUSTOM_GOAL_ID);
              setInspectedMonthIdx(null);
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
              selectedGoalId === CUSTOM_GOAL_ID
                ? 'border-indigo-400/40 bg-indigo-500/15 text-[#F4F4F5]'
                : 'border-white/[0.08] bg-[#0D0D12]/60 text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" strokeWidth={1.75} />
            <span>Własna kwota</span>
          </button>
        </div>

        {/* Custom target amount input OR selected goal summary strip */}
        {activeGoal.isCustom ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 px-3.5 py-2.5">
            <label
              htmlFor={`${uid}-custom-target`}
              className="text-xs font-medium text-[#A1A1AA]"
            >
              Docelowa kwota symulacji (zł):
            </label>
            <input
              id={`${uid}-custom-target`}
              type="text"
              inputMode="numeric"
              value={customTargetText}
              onChange={(e) => setCustomTargetText(e.target.value)}
              className="min-h-[36px] w-32 rounded-lg border border-white/[0.12] bg-[#14141A] px-2.5 text-right font-mono text-sm font-semibold text-[#F4F4F5] tabular-nums focus:border-indigo-400 focus:outline-none"
              placeholder="5000"
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0D0D12]/60 px-3.5 py-2 text-xs tabular-nums">
            <span className="text-[#A1A1AA]">
              Zebrano:{' '}
              <strong className="font-mono text-[#F4F4F5]">
                {formatAnalyticsPln(projection.currentPln)}
              </strong>{' '}
              z{' '}
              <strong className="font-mono text-[#F4F4F5]">
                {formatAnalyticsPln(projection.targetPln)}
              </strong>
            </span>
            <span className="text-[#71717A]">
              Do celu:{' '}
              <strong className="font-mono text-indigo-300">
                {formatAnalyticsPln(projection.remainingPln)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Interactive Obsidian Sliders Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {/* Slider 1: Dodatkowa kwota miesięcznie (0 – 2 000 zł, step 50 zł) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 p-3.5 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor={`${uid}-extra-slider`}
              className="text-xs font-medium text-[#F4F4F5]"
            >
              Dodatkowa kwota miesięcznie
            </label>
            <span className="font-mono text-sm font-bold text-indigo-300 tabular-nums">
              +{formatAnalyticsPln(extraMonthlyPln)}
            </span>
          </div>

          <input
            id={`${uid}-extra-slider`}
            type="range"
            min={0}
            max={2000}
            step={50}
            value={extraMonthlyPln}
            onChange={(e) => setExtraMonthlyPln(Number(e.target.value))}
            style={
              {
                '--slider-pct': `${extraSliderPct}%`,
                '--slider-fill': '#818cf8',
              } as React.CSSProperties
            }
            className="obsidian-slider"
          />

          <div className="flex items-center justify-between text-[10px] text-[#71717A] tabular-nums">
            <span>0 zł</span>
            <span>+1 000 zł</span>
            <span>+2 000 zł</span>
          </div>
        </div>

        {/* Slider 2: Ograniczenie topowej kategorii wydatków (0% – 40%) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0D0D12]/70 p-3.5 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor={`${uid}-cut-slider`}
              className="min-w-0 truncate text-xs font-medium text-[#F4F4F5]"
              title={`Ograniczenie kategorii: ${baseline.topCategory.category}`}
            >
              Ograniczenie: <span className="text-emerald-300">{baseline.topCategory.category}</span>
            </label>
            <span className="shrink-0 font-mono text-sm font-bold text-emerald-300 tabular-nums">
              −{topCategoryCutPercent}%
            </span>
          </div>

          <input
            id={`${uid}-cut-slider`}
            type="range"
            min={0}
            max={40}
            step={1}
            value={topCategoryCutPercent}
            onChange={(e) => setTopCategoryCutPercent(Number(e.target.value))}
            style={
              {
                '--slider-pct': `${cutSliderPct}%`,
                '--slider-fill': '#34d399',
              } as React.CSSProperties
            }
            className="obsidian-slider"
          />

          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#71717A] tabular-nums">
            <span>
              Baza: {formatAnalyticsPln(baseline.topCategory.monthlyPln)}/mies. (
              {baseline.topCategory.periodLabel})
            </span>
            <span className="font-mono font-semibold text-emerald-300">
              +{formatAnalyticsPln(projection.categoryCutSavingsPln)}/mies.
            </span>
          </div>
        </div>
      </div>

      {/* Dual-Line Glowing SVG Projection Chart */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B10]/85 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
              <span className="inline-block w-4 border-t-2 border-dashed border-[#71717A]" />
              <span>
                Obecne tempo ({formatAnalyticsPln(projection.baselineMonthlyPacePln)}/mies.)
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#F4F4F5] font-medium">
              <span className="inline-block h-0.5 w-4 rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400" />
              <span>
                Twój nowy plan ({formatAnalyticsPln(Math.round(animatedNewPace))}/mies.)
              </span>
            </span>
          </div>
          <span className="text-[10px] text-[#71717A]">
            {baseline.paceSourceLabel}
          </span>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label="Wykres projekcji oszczędności porównujący obecne tempo i nowy plan"
            onMouseLeave={() => setInspectedMonthIdx(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#818CF8" />
                <stop offset="100%" stopColor="#34D399" />
              </linearGradient>
              <linearGradient id={areaGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.22" />
                <stop offset="60%" stopColor="#6366F1" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
              </linearGradient>
              <filter id={glowFilterId} x="-10%" y="-20%" width="120%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Horizontal subtle dashed gridlines & Y labels */}
            {yTicks.map((tickVal, idx) => {
              const y = getY(tickVal);
              const isGoalLine = idx === yTicks.length - 1;
              return (
                <g key={`ytick-${tickVal}-${idx}`}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke={
                      isGoalLine
                        ? 'rgba(52, 211, 153, 0.28)'
                        : 'rgba(255, 255, 255, 0.06)'
                    }
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={isGoalLine ? '#34D399' : '#71717A'}
                    fontSize="10"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {tickVal >= 1000
                      ? `${(tickVal / 1000).toFixed(tickVal % 1000 === 0 ? 0 : 1)} tys.`
                      : `${tickVal} zł`}
                  </text>
                </g>
              );
            })}

            {/* Area under projected curve */}
            {projectedAreaD && (
              <path d={projectedAreaD} fill={`url(#${areaGradientId})`} />
            )}

            {/* Baseline dashed muted line ("Obecne tempo") */}
            {baselinePathD && (
              <path
                d={baselinePathD}
                fill="none"
                stroke="#71717A"
                strokeWidth={2}
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
            )}

            {/* Projected glowing curve ("Twój nowy plan") */}
            {projectedPathD && (
              <path
                d={projectedPathD}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth={2.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${glowFilterId})`}
              />
            )}

            {/* Milestone dot where new plan crosses goal */}
            {projectedHitPoint && (
              <g>
                <circle
                  cx={getX(projectedHitPoint.monthIndex)}
                  cy={getY(projectedHitPoint.projectedPln)}
                  r={7}
                  fill="rgba(52, 211, 153, 0.22)"
                />
                <circle
                  cx={getX(projectedHitPoint.monthIndex)}
                  cy={getY(projectedHitPoint.projectedPln)}
                  r={3.8}
                  fill="#34D399"
                  stroke="#09090B"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Active inspected crosshair & dots */}
            {activeInspectedPoint && (
              <g>
                <line
                  x1={getX(activeInspectedPoint.monthIndex)}
                  y1={padT}
                  x2={getX(activeInspectedPoint.monthIndex)}
                  y2={padT + plotH}
                  stroke="rgba(255, 255, 255, 0.18)"
                  strokeWidth={1}
                />
                <circle
                  cx={getX(activeInspectedPoint.monthIndex)}
                  cy={getY(activeInspectedPoint.baselinePln)}
                  r={3.5}
                  fill="#A1A1AA"
                  stroke="#09090B"
                  strokeWidth={1.5}
                />
                <circle
                  cx={getX(activeInspectedPoint.monthIndex)}
                  cy={getY(activeInspectedPoint.projectedPln)}
                  r={4.2}
                  fill="#818CF8"
                  stroke="#F4F4F5"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* X-axis Polish month labels */}
            {xTickIndices.map((mIdx) => {
              const pt = projection.points[mIdx];
              if (!pt) return null;
              return (
                <text
                  key={`xtick-${mIdx}`}
                  x={getX(mIdx)}
                  y={svgH - 8}
                  textAnchor="middle"
                  fill="#71717A"
                  fontSize="10"
                >
                  {pt.shortLabel}
                </text>
              );
            })}

            {/* Invisible interactive hover/tap columns for every month */}
            {projection.points.map((pt) => {
              const colW = plotW / Math.max(1, projection.points.length);
              const cx = getX(pt.monthIndex);
              return (
                <rect
                  key={`hit-${pt.monthIndex}`}
                  x={Math.max(padL, cx - colW / 2)}
                  y={padT}
                  width={colW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setInspectedMonthIdx(pt.monthIndex)}
                  onClick={() =>
                    setInspectedMonthIdx((prev) =>
                      prev === pt.monthIndex ? null : pt.monthIndex
                    )
                  }
                />
              );
            })}
          </svg>
        </div>

        {/* Interactive Dark Glass Month Readout */}
        {activeInspectedPoint && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.1] bg-[#121217]/95 px-3 py-2 text-xs backdrop-blur-xl tabular-nums">
            <span className="font-semibold text-[#F4F4F5]">
              {activeInspectedPoint.monthIndex === 0
                ? 'Stan na dziś'
                : `Za ${formatPolishCount(activeInspectedPoint.monthIndex, PL_MONTH_NOUN)} (${activeInspectedPoint.shortLabel})`}
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="text-[#A1A1AA]">
                Obecnie:{' '}
                <strong className="font-mono text-[#F4F4F5]">
                  {formatAnalyticsPln(activeInspectedPoint.baselinePln)}
                </strong>
              </span>
              <span className="text-emerald-300">
                Nowy plan:{' '}
                <strong className="font-mono text-emerald-200">
                  {formatAnalyticsPln(activeInspectedPoint.projectedPln)}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Highlight Banner */}
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          projection.monthsSaved > 0 || projection.isAlreadyReached
            ? 'border-emerald-400/30 bg-gradient-to-r from-indigo-500/[0.12] via-[#121217] to-emerald-500/[0.12]'
            : 'border-white/[0.08] bg-[#0D0D12]/80'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              projection.monthsSaved > 0 || projection.isAlreadyReached
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-indigo-500/15 text-indigo-300'
            }`}
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-snug text-[#F4F4F5] sm:text-sm tabular-nums">
              {projection.impactHeadline}
            </p>
            {!projection.isAlreadyReached && (
              <p className="mt-0.5 text-[11px] text-[#A1A1AA] tabular-nums">
                Obecne tempo: {formatPolishCount(projection.baselineMonths, PL_MONTH_NOUN)} → Nowy plan:{' '}
                <strong className="font-mono text-[#F4F4F5]">
                  {formatPolishCount(projection.projectedMonths, PL_MONTH_NOUN)}
                </strong>
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#121217]/90 px-3.5 py-2 text-left sm:text-right tabular-nums">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
            Dodatkowo rocznie
          </p>
          <p className="font-mono text-base font-bold text-emerald-300">
            +{formatAnalyticsPln(Math.round(animatedExtraYearly))}
          </p>
        </div>
      </div>
    </SpotlightCard>
  );
}
