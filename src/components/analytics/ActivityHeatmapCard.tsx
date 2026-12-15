import React, { useMemo, useState } from 'react';
import { CalendarDays, Flame } from 'lucide-react';
import type {
  Chore,
  Expense,
  SharedTodo,
  ShoppingItem,
} from '../../types/synclife';
import { SpotlightCard } from '../common/SpotlightCard';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import {
  build12WeekHouseholdHeatmap,
  formatHeatmapTooltipText,
  HEATMAP_DAYS_PER_WEEK,
  HEATMAP_LEVEL_COLORS,
  HEATMAP_WEEKDAY_LABELS,
  HEATMAP_WEEKS,
  type HeatmapCell,
} from '../../utils/heatmapHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';

interface ActivityHeatmapCardProps {
  expenses: Expense[];
  chores: Chore[];
  todos: SharedTodo[];
  shoppingItems: ShoppingItem[];
  className?: string;
}

const LEGEND_LEVELS = [0, 1, 2, 3, 4] as const;

export const ActivityHeatmapCard: React.FC<ActivityHeatmapCardProps> = ({
  expenses,
  chores,
  todos,
  shoppingItems,
  className = '',
}) => {
  const heatmap = useMemo(
    () =>
      build12WeekHouseholdHeatmap(expenses, chores, todos, shoppingItems),
    [expenses, chores, todos, shoppingItems]
  );

  // Default inspected cell: today (or most recent active cell if today is empty)
  const defaultCellKey = useMemo(() => {
    if (heatmap.todayCell.total > 0) return heatmap.todayCell.dateKey;
    for (let i = heatmap.flatCells.length - 1; i >= 0; i -= 1) {
      const c = heatmap.flatCells[i];
      if (!c.isFuture && c.total > 0) return c.dateKey;
    }
    return heatmap.todayCell.dateKey;
  }, [heatmap]);

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);

  const activeCell: HeatmapCell = useMemo(() => {
    const targetKey = hoveredKey ?? pinnedKey ?? defaultCellKey;
    return (
      heatmap.flatCells.find((c) => c.dateKey === targetKey && !c.isFuture) ??
      heatmap.todayCell
    );
  }, [hoveredKey, pinnedKey, defaultCellKey, heatmap]);

  const animatedTotalActivities = Math.round(
    useAnimatedNumber(heatmap.totalActivities, 600)
  );
  const animatedStreakDays = Math.round(
    useAnimatedNumber(heatmap.currentStreakDays, 600)
  );
  const animatedActiveDays = Math.round(
    useAnimatedNumber(heatmap.activeDaysCount, 600)
  );

  // Build month header map indexed by weekIndex (0..11)
  const monthLabelByWeek = useMemo(() => {
    const map = new Map<number, string>();
    let lastPlaced = -3;
    for (const h of heatmap.monthHeaders) {
      // Avoid overlapping labels when a month boundary falls immediately after week 0
      if (h.weekIndex - lastPlaced >= 2 || h.weekIndex === 0) {
        map.set(h.weekIndex, h.label);
        lastPlaced = h.weekIndex;
      }
    }
    return map;
  }, [heatmap.monthHeaders]);

  const hasStreak = heatmap.currentStreakDays > 0;

  return (
    <SpotlightCard
      as="section"
      className={`rounded-2xl p-4 sm:p-5 space-y-4 ${className}`}
      aria-label="Mapa rytmu domu — aktywność z ostatnich 12 tygodni"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/12 text-indigo-300">
            <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight text-[#F4F4F5]">
              Mapa rytmu domu
            </h3>
            <p className="text-[11px] text-[#71717A]">
              Ostatnie 12 tygodni · zadania, zakupy i wydatki
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors ${
              hasStreak
                ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                : 'border-white/[0.08] bg-white/[0.04] text-[#A1A1AA]'
            }`}
          >
            <Flame
              className={`h-3.5 w-3.5 ${
                hasStreak ? 'text-amber-400' : 'text-[#71717A]'
              }`}
              strokeWidth={1.75}
            />
            <span>
              Seria:{' '}
              <strong className="font-semibold text-[#F4F4F5]">
                {formatPolishCount(animatedStreakDays, PL_NOUNS.day)}
              </strong>
            </span>
          </span>

          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#A1A1AA] tabular-nums">
            <strong className="font-semibold text-[#F4F4F5]">
              {animatedTotalActivities.toLocaleString('pl-PL')}
            </strong>
            <span>łącznie</span>
            <span className="text-[#52525B]">·</span>
            <span>{animatedActiveDays} aktywnych dni</span>
          </span>
        </div>
      </div>

      {/* 12-week × 7-day Obsidian Heatmap Grid */}
      <div className="space-y-1.5">
        {/* Month headers aligned with 12 columns */}
        <div className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-2">
          <span aria-hidden="true" />
          <div className="grid grid-cols-12 gap-1 sm:gap-1.5">
            {Array.from({ length: HEATMAP_WEEKS }, (_, weekIdx) => (
              <span
                key={`month-${weekIdx}`}
                className="text-[10px] font-medium capitalize text-[#71717A] leading-none truncate"
              >
                {monthLabelByWeek.get(weekIdx) ?? ''}
              </span>
            ))}
          </div>
        </div>

        {/* 7 weekday rows × 12 week columns */}
        <div
          className="space-y-1 sm:space-y-1.5"
          onMouseLeave={() => setHoveredKey(null)}
        >
          {Array.from({ length: HEATMAP_DAYS_PER_WEEK }, (_, rowIdx) => {
            const showLabel =
              rowIdx === 0 || rowIdx === 2 || rowIdx === 4 || rowIdx === 6;
            return (
              <div
                key={`row-${rowIdx}`}
                className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-2"
              >
                <span className="text-[10px] font-medium text-[#71717A] leading-none select-none">
                  {showLabel ? HEATMAP_WEEKDAY_LABELS[rowIdx] : ''}
                </span>

                <div className="grid grid-cols-12 gap-1 sm:gap-1.5">
                  {heatmap.weeks.map((weekCol, weekIdx) => {
                    const cell = weekCol[rowIdx];
                    const isSelected = activeCell.dateKey === cell.dateKey;
                    const tooltipText = formatHeatmapTooltipText(cell);

                    if (cell.isFuture) {
                      return (
                        <div
                          key={cell.dateKey}
                          aria-hidden="true"
                          className="aspect-square w-full max-h-[22px] rounded-[4px] border border-dashed border-white/[0.05] bg-[#121217]/50 opacity-35"
                        />
                      );
                    }

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onMouseEnter={() => setHoveredKey(cell.dateKey)}
                        onFocus={() => setHoveredKey(cell.dateKey)}
                        onClick={() =>
                          setPinnedKey((prev) =>
                            prev === cell.dateKey ? null : cell.dateKey
                          )
                        }
                        title={tooltipText}
                        aria-label={`${cell.weekdayLabel}, ${tooltipText}`}
                        aria-pressed={isSelected}
                        style={{
                          backgroundColor: HEATMAP_LEVEL_COLORS[cell.level],
                        }}
                        className={`aspect-square w-full max-h-[22px] rounded-[4px] border transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/90 ${
                          cell.level === 0
                            ? 'border-white/[0.06]'
                            : cell.level === 4
                              ? 'border-emerald-300/40'
                              : 'border-white/[0.12]'
                        } ${
                          isSelected
                            ? 'scale-[1.12] ring-1 ring-white/80 z-10'
                            : cell.isToday
                              ? 'ring-1 ring-white/45 ring-offset-1 ring-offset-[#121217]'
                              : 'hover:scale-[1.1]'
                        }`}
                        data-week={weekIdx}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dark Glass Tooltip & Intensity Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/[0.09] bg-[#0D0D12]/85 px-3 py-2 backdrop-blur-xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-[3px] border border-white/15"
              style={{
                backgroundColor: HEATMAP_LEVEL_COLORS[activeCell.level],
              }}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-[#F4F4F5] tabular-nums">
              {formatHeatmapTooltipText(activeCell)}
            </span>
            {activeCell.isToday && (
              <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                Dziś
              </span>
            )}
          </div>

          {activeCell.total > 0 && (
            <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA] tabular-nums">
              <span>Zadania: {activeCell.tasks}</span>
              <span className="text-[#52525B]">·</span>
              <span>Zakupy: {activeCell.shopping}</span>
              <span className="text-[#52525B]">·</span>
              <span>Wydatki: {activeCell.expenses}</span>
            </div>
          )}
        </div>

        {/* 5-step Obsidian intensity legend */}
        <div
          className="flex items-center gap-1.5 text-[10px] text-[#71717A]"
          aria-label="Legenda intensywności aktywności"
        >
          <span>Mniej</span>
          <div className="flex items-center gap-1">
            {LEGEND_LEVELS.map((lvl) => (
              <span
                key={`legend-${lvl}`}
                className="h-2.5 w-2.5 rounded-[3px] border border-white/[0.08]"
                style={{ backgroundColor: HEATMAP_LEVEL_COLORS[lvl] }}
              />
            ))}
          </div>
          <span>Więcej</span>
        </div>
      </div>
    </SpotlightCard>
  );
};
