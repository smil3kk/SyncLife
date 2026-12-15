import { useId, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  PieChart,
  Scale,
  Target,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Chore,
  Expense,
  SavingsGoal,
  SharedTodo,
  ShoppingItem,
  UserProfile,
} from '../../types/synclife';
import {
  aggregateExpensesByCategory,
  aggregateLast7DaysActivity,
  aggregatePartnerChoreBalance,
  computeGoalsAndBudgetRings,
  formatAnalyticsPln,
  type AnalyticsTimeframe,
  type CategoryBreakdownDatum,
  type DailyActivityDatum,
  type ProgressRingDatum,
  type RingTone,
} from '../../utils/analyticsHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';
import { EmptyState } from '../common/EmptyState';
import { SpotlightCard } from '../common/SpotlightCard';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

interface HouseholdAnalyticsPanelProps {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  savingsGoals: SavingsGoal[];
  chores: Chore[];
  todos: SharedTodo[];
  shoppingItems: ShoppingItem[];
  partners: UserProfile[];
  idPrefix?: string;
}

const RING_TONE_STYLES: Record<
  RingTone,
  { stroke: string; text: string; badge: string }
> = {
  indigo: {
    stroke: '#818CF8',
    text: 'text-indigo-300',
    badge: 'bg-indigo-500/12 text-indigo-300 border-indigo-400/25',
  },
  emerald: {
    stroke: '#34D399',
    text: 'text-emerald-300',
    badge: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
  },
  amber: {
    stroke: '#F59E0B',
    text: 'text-amber-300',
    badge: 'bg-amber-500/12 text-amber-200 border-amber-400/30',
  },
  rose: {
    stroke: '#F43F5E',
    text: 'text-rose-300',
    badge: 'bg-rose-500/12 text-rose-300 border-rose-400/30',
  },
};

function RadialProgressRing({ ring }: { ring: ProgressRingDatum }) {
  const size = 80;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ring.percent / 100);
  const style = RING_TONE_STYLES[ring.tone];
  const animatedPercent = Math.round(useAnimatedNumber(ring.rawPercent));

  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 transition-colors hover:border-[var(--border-strong)]">
      <div className="relative h-20 w-20 shrink-0">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.07)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={style.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-mono text-sm font-bold tracking-tight tabular-nums ${style.text}`}
          >
            {animatedPercent}%
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
          {ring.label}
        </p>
        <p className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
          {formatAnalyticsPln(ring.currentPln)}{' '}
          <span className="text-[var(--text-muted)]">
            / {formatAnalyticsPln(ring.targetPln)}
          </span>
        </p>
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${style.badge}`}
        >
          {ring.subtitle}
        </span>
      </div>
    </div>
  );
}

function ExpensesDonutChart({
  items,
  totalPln,
  activeCategory,
  onSelectCategory,
}: {
  items: CategoryBreakdownDatum[];
  totalPln: number;
  activeCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
}) {
  const size = 168;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Precompute cumulative offsets cleanly
  const segments = useMemo(() => {
    let runningFraction = 0;
    return items.map((item) => {
      const fraction = totalPln > 0 ? item.totalPln / totalPln : 0;
      const startFraction = runningFraction;
      runningFraction += fraction;
      // Leave tiny subtle visual gap when multiple slices exist
      const gapLength = items.length > 1 ? 3 : 0;
      const segLength = Math.max(0, fraction * circumference - gapLength);
      return {
        ...item,
        segLength,
        dashOffset: -startFraction * circumference,
      };
    });
  }, [items, totalPln, circumference]);

  const activeItem =
    segments.find((s) => s.category === activeCategory) ?? null;

  return (
    <div className="relative flex flex-col items-center justify-center">
      <div className="relative h-44 w-44 shrink-0">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-full w-full -rotate-90"
          role="img"
          aria-label="Wykres wydatków według kategorii"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.06)"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => {
            const isDimmed =
              activeCategory !== null && activeCategory !== seg.category;
            return (
              <motion.circle
                key={seg.category}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={
                  activeCategory === seg.category
                    ? strokeWidth + 3
                    : strokeWidth
                }
                strokeLinecap="butt"
                strokeDasharray={`${seg.segLength} ${circumference}`}
                initial={{ strokeDashoffset: circumference, opacity: 0.4 }}
                animate={{
                  strokeDashoffset: seg.dashOffset,
                  opacity: isDimmed ? 0.32 : 1,
                }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => onSelectCategory(seg.category)}
                onMouseLeave={() => onSelectCategory(null)}
                onClick={() =>
                  onSelectCategory(
                    activeCategory === seg.category ? null : seg.category
                  )
                }
              />
            );
          })}
        </svg>

        {/* Center total or hovered category readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeItem ? activeItem.category : 'Łącznie'}
          </span>
          <span className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
            {formatAnalyticsPln(activeItem ? activeItem.totalPln : totalPln)}
          </span>
          {activeItem && (
            <span className="mt-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] tabular-nums">
              {activeItem.percent}% · {activeItem.count} poz.
            </span>
          )}
        </div>
      </div>

      {/* Interactive Dark Glass Tooltip */}
      <AnimatePresence>
        {activeItem && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="mt-2 w-full rounded-xl border border-white/[0.12] bg-[#121217]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: activeItem.color }}
                />
                {activeItem.category}
              </span>
              <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                {formatAnalyticsPln(activeItem.totalPln, { decimals: true })}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
              Udział: {activeItem.percent}% · Transakcje: {activeItem.count}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SevenDayActivityChart({
  days,
  maxDaily,
  totalActions,
}: {
  days: DailyActivityDatum[];
  maxDaily: number;
  totalActions: number;
}) {
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const gradientId = useId();

  if (totalActions === 0) {
    return (
      <EmptyState
        icon={Activity}
        tone="amber"
        compact
        title="Brak aktywności z ostatnich 7 dni"
        description="Ukończone zadania, zakupy i zapisane wydatki pojawią się tutaj automatycznie."
      />
    );
  }

  const chartHeight = 112;
  const topPad = 14;
  const usableHeight = chartHeight - topPad;
  const safeMax = Math.max(2, maxDaily);
  const gridTicks = [0.25, 0.5, 0.75, 1];

  const activeDay =
    days.find((d) => d.dateKey === selectedDayKey) ??
    days.find((d) => d.isToday) ??
    days[days.length - 1];

  // Build smooth SVG trend polyline points over the 7 column centers
  const svgWidth = 350;
  const colWidth = svgWidth / 7;
  const linePoints = days
    .map((day, idx) => {
      const cx = colWidth * idx + colWidth / 2;
      const y = topPad + usableHeight * (1 - day.total / safeMax);
      return `${cx.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    days.length > 0
      ? `M ${(colWidth / 2).toFixed(1)},${chartHeight} ` +
        days
          .map((day, idx) => {
            const cx = colWidth * idx + colWidth / 2;
            const y = topPad + usableHeight * (1 - day.total / safeMax);
            return `L ${cx.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ') +
        ` L ${(colWidth * 6 + colWidth / 2).toFixed(1)},${chartHeight} Z`
      : '';

  return (
    <div className="space-y-3">
      {/* Interactive SVG Bar + Subtle Area Sparkline */}
      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight + 28}`}
          className="h-40 w-full select-none"
          role="img"
          aria-label="Aktywność gospodarstwa domowego z ostatnich 7 dni"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818CF8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle dashed dark-mode gridlines */}
          {gridTicks.map((ratio) => {
            const y = topPad + usableHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1="0"
                y1={y}
                x2={svgWidth}
                y2={y}
                stroke="rgba(255, 255, 255, 0.06)"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
            );
          })}

          {/* Subtle area backdrop */}
          <path d={areaPath} fill={`url(#${gradientId})`} />
          <polyline
            fill="none"
            stroke="rgba(129, 140, 248, 0.35)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />

          {/* 7 Rounded Stacked Bars */}
          {days.map((day, idx) => {
            const cx = colWidth * idx + colWidth / 2;
            const barW = 20;
            const x = cx - barW / 2;
            const isSelected = activeDay?.dateKey === day.dateKey;

            const totalH =
              day.total > 0
                ? Math.max(8, (day.total / safeMax) * usableHeight)
                : 4;
            const tasksH =
              day.total > 0 ? (day.tasks / day.total) * totalH : 0;
            const shopH =
              day.total > 0 ? (day.shopping / day.total) * totalH : 0;
            const expH =
              day.total > 0 ? Math.max(0, totalH - tasksH - shopH) : 0;

            const yExp = chartHeight - expH;
            const yShop = yExp - shopH;
            const yTasks = yShop - tasksH;

            return (
              <g
                key={day.dateKey}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedDayKey(day.dateKey)}
                onClick={() => setSelectedDayKey(day.dateKey)}
              >
                {/* Invisible touch hit column */}
                <rect
                  x={colWidth * idx}
                  y={0}
                  width={colWidth}
                  height={chartHeight + 28}
                  fill={isSelected ? 'rgba(255, 255, 255, 0.03)' : 'transparent'}
                  rx={8}
                />

                {day.total === 0 ? (
                  <rect
                    x={x}
                    y={chartHeight - 4}
                    width={barW}
                    height={4}
                    rx={2}
                    fill="rgba(255, 255, 255, 0.08)"
                  />
                ) : (
                  <>
                    {expH > 0 && (
                      <motion.rect
                        x={x}
                        width={barW}
                        rx={3}
                        fill="#F59E0B"
                        initial={{ y: chartHeight, height: 0 }}
                        animate={{ y: yExp, height: expH }}
                        transition={{ duration: 0.42, delay: idx * 0.03 }}
                      />
                    )}
                    {shopH > 0 && (
                      <motion.rect
                        x={x}
                        width={barW}
                        rx={3}
                        fill="#34D399"
                        initial={{ y: chartHeight, height: 0 }}
                        animate={{ y: yShop, height: shopH }}
                        transition={{ duration: 0.42, delay: idx * 0.03 }}
                      />
                    )}
                    {tasksH > 0 && (
                      <motion.rect
                        x={x}
                        width={barW}
                        rx={4}
                        fill="#818CF8"
                        initial={{ y: chartHeight, height: 0 }}
                        animate={{ y: yTasks, height: tasksH }}
                        transition={{ duration: 0.42, delay: idx * 0.03 }}
                      />
                    )}
                  </>
                )}

                {/* Muted Polish weekday label */}
                <text
                  x={cx}
                  y={chartHeight + 18}
                  textAnchor="middle"
                  fill={day.isToday || isSelected ? '#F4F4F5' : '#71717A'}
                  fontSize="11"
                  fontWeight={day.isToday || isSelected ? '600' : '500'}
                >
                  {day.weekdayLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Crisp Obsidian Glass Day Breakdown Tooltip Strip */}
      {activeDay && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#121217]/90 px-3 py-2 text-xs backdrop-blur-xl tabular-nums">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              {activeDay.weekdayLabel} · {activeDay.shortDateLabel}
            </span>
            {activeDay.isToday && (
              <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                Dziś
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-400" />
              Zadania: <strong className="font-mono text-[var(--text-primary)]">{activeDay.tasks}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Zakupy: <strong className="font-mono text-[var(--text-primary)]">{activeDay.shopping}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Wydatki: <strong className="font-mono text-[var(--text-primary)]">{activeDay.expenses}</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function HouseholdAnalyticsPanel({
  expenses,
  weeklyBudgetLimit,
  savingsGoals,
  chores,
  todos,
  shoppingItems,
  partners,
  idPrefix = 'analytics',
}: HouseholdAnalyticsPanelProps) {
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('week');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const expensesBreakdown = useMemo(
    () => aggregateExpensesByCategory(expenses, timeframe),
    [expenses, timeframe]
  );

  const progressRings = useMemo(
    () =>
      computeGoalsAndBudgetRings(
        expenses,
        weeklyBudgetLimit,
        savingsGoals,
        timeframe
      ),
    [expenses, weeklyBudgetLimit, savingsGoals, timeframe]
  );

  const choreBalance = useMemo(
    () => aggregatePartnerChoreBalance(chores, todos, partners, timeframe),
    [chores, todos, partners, timeframe]
  );

  const weeklyActivity = useMemo(
    () => aggregateLast7DaysActivity(expenses, chores, todos, shoppingItems),
    [expenses, chores, todos, shoppingItems]
  );

  const animatedExpensesTotal = useAnimatedNumber(expensesBreakdown.totalPln);
  const animatedCompletedTasks = Math.round(
    useAnimatedNumber(choreBalance.totalCompleted)
  );
  const animatedWeeklyActions = Math.round(
    useAnimatedNumber(weeklyActivity.totalActions)
  );

  return (
    <section
      aria-labelledby={`${idPrefix}-heading`}
      className="space-y-4"
    >
      {/* Top Header + Animated Segmented Timeframe Toggle */}
      <div className="obsidian-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[var(--accent)]">
            <BarChart3 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2
              id={`${idPrefix}-heading`}
              className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base"
            >
              Analityka domu i finansów
            </h2>
            <p className="truncate text-xs text-[var(--text-muted)]">
              Dane liczone na żywo z Waszego Firestore
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Zakres czasu analityki"
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1 sm:w-auto sm:min-w-[240px]"
        >
          {(
            [
              { id: 'week', label: 'Ten tydzień' },
              { id: 'month', label: 'Ten miesiąc' },
            ] as { id: AnalyticsTimeframe; label: string }[]
          ).map((opt) => {
            const active = timeframe === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTimeframe(opt.id);
                  setActiveCategory(null);
                }}
                className={`relative min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${idPrefix}-timeframe-pill`}
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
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
      </div>

      {/* 2x2 Responsive Obsidian Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1. Wydatki wg kategorii (Animated Donut + Ranked Horizontal Bars) */}
        <SpotlightCard
          as="article"
          className="rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-indigo-400">
                <PieChart className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  Wydatki wg kategorii
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {timeframe === 'week' ? 'Ostatnie 7 dni' : 'Bieżący miesiąc'} ·{' '}
                  {formatPolishCount(
                    expensesBreakdown.transactionCount,
                    PL_NOUNS.transaction
                  )}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
              {formatAnalyticsPln(animatedExpensesTotal)}
            </span>
          </div>

          {expensesBreakdown.items.length === 0 ? (
            <EmptyState
              icon={PieChart}
              tone="indigo"
              compact
              title={`Brak wydatków w okresie „${timeframe === 'week' ? 'Ten tydzień' : 'Ten miesiąc'}”`}
              description="Dodaj pierwszy wydatek w zakładce Budżet lub przez pasek poleceń AI, aby zobaczyć podział kategorii."
            />
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <ExpensesDonutChart
                  items={expensesBreakdown.items}
                  totalPln={expensesBreakdown.totalPln}
                  activeCategory={activeCategory}
                  onSelectCategory={setActiveCategory}
                />
              </div>

              <ul className="space-y-2.5 sm:col-span-7">
                {expensesBreakdown.items.slice(0, 6).map((item) => {
                  const isActive = activeCategory === item.category;
                  return (
                    <li key={item.category}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveCategory(item.category)}
                        onMouseLeave={() => setActiveCategory(null)}
                        onClick={() =>
                          setActiveCategory(isActive ? null : item.category)
                        }
                        className={`w-full rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                            : 'border-transparent hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 truncate font-medium text-[var(--text-primary)]">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.category}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {formatAnalyticsPln(item.totalPln)} · {item.percent}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(4, item.percent)}%` }}
                            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </SpotlightCard>

        {/* 2. Pierścienie postępu celów (Goals & Budget Progress Rings) */}
        <SpotlightCard
          as="article"
          className="rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-emerald-400">
                <Target className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  Pierścienie postępu celów
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Wykorzystanie budżetu i wspólne skarbonki
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {progressRings.map((ring) => (
              <RadialProgressRing key={ring.id} ring={ring} />
            ))}
          </div>
        </SpotlightCard>

        {/* 3. Balans obowiązków (Partner Chore Balance Dual Split Bar) */}
        <SpotlightCard
          as="article"
          className="rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-indigo-400">
                <Scale className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  Balans obowiązków
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {timeframe === 'week' ? 'Ten tydzień' : 'Ten miesiąc'} ·{' '}
                  {formatPolishCount(animatedCompletedTasks, PL_NOUNS.task)}
                </p>
              </div>
            </div>
          </div>

          {choreBalance.totalCompleted === 0 || choreBalance.entries.length === 0 ? (
            <EmptyState
              icon={Scale}
              tone="indigo"
              compact
              title="Brak ukończonych obowiązków w tym okresie"
              description="Odhacz zadanie w zakładce Dom i Kot lub Plan, aby zobaczyć wspólny balans."
            />
          ) : (
            <div className="space-y-4">
              {/* Dual-partner animated split bar */}
              <div className="space-y-2">
                <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/[0.06] p-0.5 gap-1">
                  {choreBalance.entries.map((entry) => (
                    <motion.div
                      key={entry.uid}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, entry.percent)}%` }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: entry.accentHex }}
                      title={`${entry.firstName}: ${formatPolishCount(entry.completedCount, PL_NOUNS.task)} (${entry.percent}%)`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {choreBalance.entries.map((entry) => (
                    <div
                      key={entry.uid}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[#09090B]"
                          style={{ backgroundColor: entry.accentHex }}
                        >
                          {entry.initials}
                        </span>
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {entry.firstName}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="font-mono text-lg font-bold text-[var(--text-primary)]">
                          {entry.percent}%
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {formatPolishCount(entry.completedCount, PL_NOUNS.task)} · {entry.effortPoints} pkt
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <p className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2 text-xs text-[var(--text-secondary)]">
                {choreBalance.summaryText}
              </p>
            </div>
          )}
        </SpotlightCard>

        {/* 4. Aktywność z ostatnich 7 dni (7-Day Combined Household Activity) */}
        <SpotlightCard
          as="article"
          className="rounded-2xl p-4 sm:p-5 space-y-4 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-amber-300">
                <Activity className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  Aktywność z ostatnich 7 dni
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Zadania, kupione produkty i zapisane wydatki
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-white/[0.04] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {formatPolishCount(animatedWeeklyActions, PL_NOUNS.action)}
            </span>
          </div>

          <SevenDayActivityChart
            days={weeklyActivity.days}
            maxDaily={weeklyActivity.maxDaily}
            totalActions={weeklyActivity.totalActions}
          />
        </SpotlightCard>
      </div>
    </section>
  );
}
