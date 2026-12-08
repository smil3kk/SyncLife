import { useState } from 'react';
import {
  CalendarCheck,
  Cat,
  ChefHat,
  Loader2,
  Mic,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { WeeklyBriefingCache } from '../../types/synclife';

interface WeeklyBriefingCardProps {
  briefing: WeeklyBriefingCache | null | undefined;
  onRefreshBriefing: () => Promise<void>;
  onOpenVoiceAssistant: () => void;
}

export function WeeklyBriefingCard({
  briefing,
  onRefreshBriefing,
  onOpenVoiceAssistant,
}: WeeklyBriefingCardProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      await onRefreshBriefing();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Nie udało się wygenerować planu tygodnia.'
      );
    } finally {
      setRefreshing(false);
    }
  };

  const tiles = briefing
    ? [
        {
          id: 'day',
          title: 'Najlepszy dzień na zakupy i ogarnianie',
          body: briefing.bestDayForShoppingAndChores,
          icon: CalendarCheck,
          tone: 'border-sky-400/30 bg-sky-500/8',
          iconTone: 'text-sky-300',
        },
        {
          id: 'money',
          title: 'Kasa i zakupy do mieszkania',
          body: briefing.moneyAndWishlist,
          icon: Wallet,
          tone: 'border-emerald-400/30 bg-emerald-500/8',
          iconTone: 'text-emerald-300',
        },
        {
          id: 'fridge',
          title: 'Lodówka i obiadki',
          body: briefing.fridgeAndDinners,
          icon: ChefHat,
          tone: 'border-amber-400/30 bg-amber-500/8',
          iconTone: 'text-amber-300',
        },
        {
          id: 'cat',
          title: 'Kot i ważne terminy',
          body: briefing.catAndDeadlines,
          icon: Cat,
          tone: 'border-rose-400/30 bg-rose-500/8',
          iconTone: 'text-rose-300',
        },
      ]
    : [];

  return (
    <section
      aria-labelledby="ai-weekly-briefing-heading"
      className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="ai-weekly-briefing-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              AI: Ogarnij nam tydzień
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {briefing
                ? `Zaktualizowano: ${briefing.updatedAtLabel} (${briefing.generatedByName}) · Wspólny podgląd dla obojga`
                : 'Jedno kliknięcie — Gemini przeanalizuje grafik, budżet, lodówkę, kota i egzaminy.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenVoiceAssistant}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
          >
            <Mic className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Asystent AI</span>
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {refreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>
              {refreshing
                ? 'Układam plan...'
                : briefing
                  ? 'Odśwież plan'
                  : 'Ogarnij tydzień'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {briefing ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <article
                key={tile.id}
                className={`rounded-2xl border p-3.5 ${tile.tone}`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`h-4 w-4 shrink-0 ${tile.iconTone}`} />
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    {tile.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {tile.body}
                </p>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/60 p-5 text-center">
          <p className="text-xs text-[var(--text-secondary)]">
            Kliknij <strong className="text-[var(--text-primary)]">„Ogarnij tydzień”</strong>, aby zapisać wspólny plan tygodnia dla Ciebie i partnera (4 konkretne karty bez marnowania zapytań AI).
          </p>
        </div>
      )}
    </section>
  );
}
