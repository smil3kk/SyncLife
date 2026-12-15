import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Play,
  Sparkles,
  Users,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  hasExplicitEnvFirebaseConfig,
} from '../lib/firebase';
import { Watermark } from '../components/common/Watermark';
import { DashboardSkeleton } from '../components/common/ViewSkeleton';

interface OnboardingPageProps {
  user: User | null;
  authLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  householdLoading: boolean;
  firestoreError: string | null;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterDemoMode: () => void;
  onCreateHousehold: (name: string, petName: string) => Promise<unknown>;
  onJoinHousehold: (inviteCode: string) => Promise<unknown>;
}

function GoogleLogo() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.29A7.22 7.22 0 0 1 4.92 12c0-.8.14-1.57.38-2.29V6.62H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.38l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.62l4 3.09c.94-2.84 3.58-4.95 6.7-4.95Z"
      />
    </svg>
  );
}

export function OnboardingPage({
  user,
  authLoading,
  signingIn,
  authError,
  householdLoading,
  firestoreError,
  onSignInWithGoogle,
  onSignOut,
  onEnterDemoMode,
  onCreateHousehold,
  onJoinHousehold,
}: OnboardingPageProps) {
  const [householdName, setHouseholdName] = useState('Nasze mieszkanie');
  const [petName, setPetName] = useState('Mruczek');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [submittingMode, setSubmittingMode] = useState<'create' | 'join' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Loading skeleton screen matching dashboard geometry (zero CLS, no generic spinner)
  if (authLoading || (user && householdLoading)) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="obsidian-glass sticky top-0 z-20 flex h-14 items-center border-b px-4 safe-top sm:px-6">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)]">
                <span className="text-sm font-bold text-[var(--accent)]">S</span>
              </div>
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                SyncLife
              </span>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Synchronizacja z Firestore...
            </span>
          </div>
        </div>
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <DashboardSkeleton label="Łączenie z SyncLife i bazą Firestore..." />
        </div>
        <Watermark className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]" />
      </div>
    );
  }

  // Step 1: Google Sign-In + Demo Mode switch
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="obsidian-modal w-full max-w-md rounded-2xl p-6 sm:p-8"
        >
          <div className="flex items-center gap-3">
            <div className="obsidian-icon-box flex h-11 w-11 items-center justify-center rounded-xl border-[var(--accent-border)] bg-[var(--accent-soft)]">
              <span className="text-lg font-bold text-[var(--accent)]">S</span>
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                SyncLife
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Wspólny dom · synchronizacja na żywo z PulseForge
              </p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Zaloguj się tym samym kontem Google co w{' '}
            <span className="font-semibold text-[var(--text-primary)]">PulseForge</span>,
            aby połączyć gospodarstwo domowe, prowadzić wspólną listę zakupów offline i
            automatycznie synchronizować kupione jedzenie.
          </p>

          <div className="mt-5 space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span>Połącz 2 konta w jeden „Wspólny Dom” 6-znakowym kodem</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span className="truncate">
                Projekt:{' '}
                <code className="font-mono text-[11px] text-[var(--text-primary)]">
                  {FIREBASE_PROJECT_ID}
                </code>{' '}
                ·{' '}
                <code className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {FIRESTORE_DATABASE_ID.slice(0, 14)}…
                </code>
              </span>
            </div>
          </div>

          {!hasExplicitEnvFirebaseConfig && (
            <p className="mt-3.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Aktywna domyślna konfiguracja z projektu PulseForge. Możesz ją nadpisać w pliku{' '}
              <code className="font-mono text-[var(--text-secondary)]">.env</code> lub
              przetestować aplikację w Trybie Demo.
            </p>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{authError}</span>
            </div>
          )}

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={() => void onSignInWithGoogle()}
              disabled={signingIn}
              className="flex min-h-[50px] w-full items-center justify-center gap-3 rounded-2xl bg-[var(--accent-solid)] px-5 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              {signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Logowanie...</span>
                </>
              ) : (
                <>
                  <GoogleLogo />
                  <span>Zaloguj się przez Google</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onEnterDemoMode}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Tryb Demo (bez logowania)</span>
            </button>
          </div>
        </motion.div>
        <Watermark className="mt-6 pb-[env(safe-area-inset-bottom)]" />
      </div>
    );
  }

  // Step 2: Signed in, no household yet — Wspólny Dom Onboarding
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmittingMode('create');
    try {
      await onCreateHousehold(
        householdName.trim() || 'Nasze mieszkanie',
        petName.trim() || 'Mruczek'
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Nie udało się utworzyć wspólnego domu.'
      );
    } finally {
      setSubmittingMode(null);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmittingMode('join');
    try {
      await onJoinHousehold(inviteCodeInput);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Nie udało się dołączyć do domu.'
      );
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl space-y-5"
      >
        {/* Top account bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'Awatar'}
                referrerPolicy="no-referrer"
                className="h-10 w-10 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent)]">
                {(user.displayName ?? user.email ?? 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {user.displayName ?? 'Konto Google'}
              </p>
              <p className="truncate text-xs text-[var(--text-secondary)]">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Wyloguj się</span>
          </button>
        </div>

        {(firestoreError || actionError) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{actionError ?? firestoreError}</span>
          </div>
        )}

        <div className="text-center">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Wspólny Dom
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Utwórz nowy dom i przekaż partnerowi 6-znakowy kod albo wpisz otrzymany kod zaproszenia.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Option A: Create household */}
          <form
            onSubmit={handleCreateSubmit}
            className="flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Home className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-semibold text-[var(--text-primary)]">
                Utwórz wspólny dom
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Wygenerujemy unikalny 6-znakowy kod zaproszenia, którym partner połączy swoje konto Google.
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="new-household-name"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Nazwa mieszkania / domu
                  </label>
                  <input
                    id="new-household-name"
                    type="text"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="np. Nasze mieszkanie"
                    maxLength={80}
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-household-pet"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Imię kota / zwierzaka
                  </label>
                  <input
                    id="new-household-pet"
                    type="text"
                    value={petName}
                    onChange={(e) => setPetName(e.target.value)}
                    placeholder="np. Mruczek"
                    maxLength={50}
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingMode !== null}
              className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {submittingMode === 'create' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Tworzenie...</span>
                </>
              ) : (
                <>
                  <span>Utwórz wspólny dom</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Option B: Join household */}
          <form
            onSubmit={handleJoinSubmit}
            className="flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-semibold text-[var(--text-primary)]">
                Dołącz do domu
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Wpisz 6-znakowy kod z aplikacji partnera, aby natychmiast połączyć oba konta.
              </p>

              <div className="mt-4">
                <label
                  htmlFor="join-invite-code"
                  className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                >
                  Kod zaproszenia
                </label>
                <input
                  id="join-invite-code"
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                  placeholder="np. K7M9P2"
                  maxLength={24}
                  autoCapitalize="characters"
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-base tracking-widest text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingMode !== null || inviteCodeInput.trim().length < 6}
              className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {submittingMode === 'join' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Łączenie kont...</span>
                </>
              ) : (
                <>
                  <span>Dołącz do domu</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onEnterDemoMode}
            className="text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            Lub wypróbuj bez łączenia w Trybie Demo
          </button>
        </div>
      </motion.div>
      <Watermark className="mt-6 pb-[env(safe-area-inset-bottom)]" />
    </div>
  );
}
