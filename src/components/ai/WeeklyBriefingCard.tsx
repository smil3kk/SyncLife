import { useState } from 'react';
import {
  CalendarCheck,
  Cat,
  ChefHat,
  KeyRound,
  Loader2,
  Mic,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { WeeklyBriefingCache } from '../../types/synclife';
import { useAiKey } from '../../context/AiKeyContext';
import { isMissingApiKeyError } from '../../services/aiService';
import { AiContentSkeleton } from '../common/ViewSkeleton';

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
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      await onRefreshBriefing();
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setError(err.message);
        openApiKeyModal({
          reason:
            'Aby wygenerować tygodniowy plan AI „Ogarnij nam tydzień”, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setError(null);
            void handleRefresh();
          },
        });
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować planu tygodnia.'
        );
      }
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
      className="obsidian-card rounded-2xl border-[var(--accent-border)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2
              id="ai-weekly-briefing-heading"
              className="text-sm font-semibold tracking-tight text-[var(--text-primary)]"
            >
              AI: Ogarnij nam tydzień
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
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
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <Mic className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
            <span>Asystent AI</span>
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {refreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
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

      {!hasApiKey && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span>Dodaj swój klucz Gemini API, aby generować plan tygodnia AI.</span>
          <button
            type="button"
            onClick={() =>
              openApiKeyModal({
                reason:
                  'Aby uruchomić „AI: Ogarnij nam tydzień”, dodaj swój klucz Gemini API.',
                onKeySaved: () => void handleRefresh(),
              })
            }
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
          >
            <KeyRound className="h-3 w-3" />
            <span>Dodaj klucz API</span>
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {refreshing ? (
        <AiContentSkeleton label="Gemini AI układa plan tygodnia na podstawie danych domu..." />
      ) : briefing ? (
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
