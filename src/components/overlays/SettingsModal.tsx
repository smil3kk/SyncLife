import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Palette,
  Smartphone,
  UserPen,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { Watermark } from '../common/Watermark';
import type { UserProfile } from '../../types/synclife';
import { GeminiApiKeySection } from '../ai/GeminiApiKeySection';
import {
  disableWebPushForUser,
  enableWebPushForUser,
  getPushPermissionState,
  getSavedLocalFcmToken,
  isWebPushSupported,
  readFirebaseVapidKey,
} from '../../lib/fcmPush';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  demoMode: boolean;
  currentUserId: string;
  currentUserName: string;
  householdName: string;
  inviteCode: string;
  partners: UserProfile[];
  onUpdateNickname: (nickname: string) => Promise<void>;
  onJoinHouseholdByCode: (code: string) => Promise<unknown>;
  onLeaveHousehold: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsModal({
  open,
  onClose,
  user,
  demoMode,
  currentUserId,
  currentUserName,
  householdName,
  inviteCode,
  partners,
  onUpdateNickname,
  onJoinHouseholdByCode,
  onLeaveHousehold,
  onSignOut,
}: SettingsModalProps) {
  const { theme, setTheme, themes } = useTheme();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  // Nickname editor state
  const [nickname, setNickname] = useState(currentUserName);
  const [savingNickname, setSavingNickname] = useState(false);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [nicknameSaved, setNicknameSaved] = useState(false);

  // Join / leave household state
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  // Web Push (FCM) toggle state
  const [pushEnabled, setPushEnabled] = useState<boolean>(
    () =>
      getPushPermissionState() === 'granted' &&
      Boolean(getSavedLocalFcmToken())
  );
  const [pushLoading, setPushLoading] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushSuccess, setPushSuccess] = useState<string | null>(null);

  const pushSupported = isWebPushSupported();
  const hasVapidKey = Boolean(readFirebaseVapidKey());

  useEffect(() => {
    if (open) {
      setNickname(currentUserName);
      setNicknameError(null);
      setNicknameSaved(false);
      setPushError(null);
      setPushSuccess(null);
      setPushEnabled(
        getPushPermissionState() === 'granted' &&
          Boolean(getSavedLocalFcmToken())
      );
    }
  }, [open, currentUserName]);

  const handleToggleWebPush = async () => {
    setPushError(null);
    setPushSuccess(null);
    setPushLoading(true);
    try {
      if (pushEnabled) {
        await disableWebPushForUser(demoMode ? null : user?.uid ?? null);
        setPushEnabled(false);
        setPushSuccess('Wyłączono powiadomienia Push na tym urządzeniu.');
        toast.info('Wyłączono powiadomienia Push');
      } else {
        const res = await enableWebPushForUser(demoMode ? null : user?.uid ?? null);
        setPushEnabled(true);
        const msg = res.savedToFirestore
          ? 'Powiadomienia Push są aktywne i zapisane na Twoim koncie!'
          : 'Powiadomienia Push włączone lokalnie (zaloguj się, aby zapisać token w chmurze).';
        setPushSuccess(msg);
        toast.success('Włączono powiadomienia Push');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się zmienić ustawień powiadomień Push.';
      setPushError(msg);
      toast.error(msg);
    } finally {
      setPushLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const partner = partners.find((p) => p.id !== currentUserId) ?? null;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success('Skopiowano kod zaproszenia', inviteCode);
    } catch {
      toast.info('Kod zaproszenia gotowy do przepisania', inviteCode);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      setNicknameError('Wpisz imię lub pseudonim.');
      return;
    }
    setNicknameError(null);
    setNicknameSaved(false);
    setSavingNickname(true);
    try {
      await onUpdateNickname(trimmed);
      setNicknameSaved(true);
      window.setTimeout(() => setNicknameSaved(false), 2400);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Nie udało się zapisać pseudonimu.';
      setNicknameError(msg);
      toast.error(msg);
    } finally {
      setSavingNickname(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);
    setJoining(true);
    try {
      await onJoinHouseholdByCode(joinCode);
      setJoinCode('');
      setJoinSuccess('Połączono konta w jednym gospodarstwie domowym!');
      toast.success('Połączono konta w jednym Wspólnym Domu!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się dołączyć do gospodarstwa.';
      setJoinError(msg);
      toast.error(msg);
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    setJoinError(null);
    setLeaving(true);
    try {
      await onLeaveHousehold();
      toast.info('Opuszczono gospodarstwo domowe');
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się opuścić gospodarstwa.';
      setJoinError(msg);
      toast.error(msg);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-modal relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="settings-modal-title"
                  className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Ustawienia
                </h2>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {householdName}
                  {demoMode ? ' · Tryb Demo' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij ustawienia"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {/* Connected Google Account / Demo Mode */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {user?.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName ?? 'Awatar'}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                        {currentUserName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {demoMode ? `${currentUserName} (Tryb Demo)` : currentUserName}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {demoMode
                          ? 'Dane lokalne bez logowania'
                          : user?.email ?? 'Konto Google'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      void onSignOut();
                    }}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{demoMode ? 'Zakończ Demo' : 'Wyloguj się'}</span>
                  </button>
                </div>

                {/* Nickname editor */}
                <form
                  onSubmit={handleSaveNickname}
                  className="border-t border-[var(--border-subtle)] pt-3.5 space-y-2"
                >
                  <label
                    htmlFor="settings-nickname"
                    className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    <UserPen className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Twój pseudonim w domu</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="settings-nickname"
                      type="text"
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        if (nicknameError) setNicknameError(null);
                      }}
                      placeholder="np. Szymon"
                      maxLength={40}
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        savingNickname ||
                        !nickname.trim() ||
                        nickname.trim() === currentUserName.trim()
                      }
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      {savingNickname ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <span>Zapisz</span>
                      )}
                    </button>
                  </div>
                  {nicknameError && (
                    <p role="alert" className="text-xs text-rose-400">
                      {nicknameError}
                    </p>
                  )}
                  {nicknameSaved && (
                    <p className="text-xs text-emerald-400">Zapisano pseudonim!</p>
                  )}
                </form>
              </section>

              {/* Household Members, Partner Status & 6-char Invite Code */}
              <section
                aria-labelledby="invite-code-title"
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                    <h3
                      id="invite-code-title"
                      className="text-sm font-semibold text-[var(--text-primary)]"
                    >
                      Wspólny Dom i partner
                    </h3>
                  </div>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                    {partners.length}/2 konta
                  </span>
                </div>

                {/* Partner connection status pill */}
                <div
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                    partner
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-500/25 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      partner ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span className="min-w-0 truncate">
                    {partner
                      ? `Połączono z partnerem: ${partner.firstName} · ${partner.status}`
                      : 'Oczekiwanie na połączenie konta partnera'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {partners.map((p) => (
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-[#0A0A0C]"
                        style={{ backgroundColor: p.accentHex }}
                      >
                        {p.initials}
                      </span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {p.firstName}
                        {p.id === currentUserId ? ' (Ty)' : ''}
                      </span>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Kod zaproszenia do domu</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Udostępnij 6-znakowy kod partnerowi — po wpisaniu go połączycie konta na żywo.
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
                    <code className="min-w-0 truncate font-mono text-sm font-semibold tracking-widest text-[var(--text-primary)]">
                      {inviteCode || '—'}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      disabled={!inviteCode}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Skopiowano</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Kopiuj kod</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Join another household by code (only in real Firebase mode) */}
                {!demoMode && (
                  <>
                    <form
                      onSubmit={handleJoinSubmit}
                      className="border-t border-[var(--border-subtle)] pt-3.5 space-y-2.5"
                    >
                      <label
                        htmlFor="settings-join-code"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Dołącz do domu partnera (kod zaproszenia)
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="settings-join-code"
                          type="text"
                          value={joinCode}
                          onChange={(e) => {
                            setJoinCode(e.target.value.toUpperCase());
                            if (joinError) setJoinError(null);
                          }}
                          placeholder="np. K7M9P2"
                          maxLength={24}
                          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm tracking-widest text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={joining || joinCode.trim().length < 6}
                          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                          {joining ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <span>Połącz</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>

                      {joinError && (
                        <p role="alert" className="flex items-start gap-1.5 text-xs text-rose-400">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{joinError}</span>
                        </p>
                      )}
                      {joinSuccess && (
                        <p className="text-xs text-emerald-400">{joinSuccess}</p>
                      )}
                    </form>

                    <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => void handleLeave()}
                        disabled={leaving}
                        className="text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-rose-400 disabled:opacity-40"
                      >
                        {leaving ? 'Opuszczanie...' : 'Opuść to gospodarstwo'}
                      </button>
                    </div>
                  </>
                )}
              </section>

              {/* Gemini AI BYOK API Key management */}
              <section aria-labelledby="gemini-byok-section-title">
                <GeminiApiKeySection />
              </section>

              {/* Web Push Notifications (FCM) for Mobile PWA & Desktop */}
              <section
                aria-labelledby="push-section-title"
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      {pushEnabled ? (
                        <Bell className="h-4 w-4" />
                      ) : (
                        <BellOff className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3
                        id="push-section-title"
                        className="text-sm font-semibold text-[var(--text-primary)]"
                      >
                        Powiadomienia Push na telefon
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Alerty o brakujących zakupach, kocie, wydatkach i szybkich pingach nawet przy zamkniętej aplikacji.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={pushEnabled}
                    disabled={pushLoading}
                    onClick={() => void handleToggleWebPush()}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      pushEnabled
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                        : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    {pushLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : pushEnabled ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Aktywne</span>
                      </>
                    ) : (
                      <span>Włącz Push</span>
                    )}
                  </button>
                </div>

                {!pushSupported && (
                  <p className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Na iPhone (iOS 16.4+) dodaj najpierw SyncLife do ekranu początkowego (Udostępnij → Do ekranu początkowego), aby odblokować Web Push.
                    </span>
                  </p>
                )}

                {pushSupported && !hasVapidKey && (
                  <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                    Wskazówka konfiguracji: dodaj klucz <code className="font-mono text-[var(--text-secondary)]">VITE_FIREBASE_VAPID_KEY</code> w pliku <code className="font-mono text-[var(--text-secondary)]">.env</code> (szczegóły w <code className="font-mono text-[var(--text-secondary)]">docs/PUSH_SETUP_PL.md</code>).
                  </p>
                )}

                {pushError && (
                  <p role="alert" className="flex items-start gap-1.5 text-xs text-rose-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{pushError}</span>
                  </p>
                )}
                {pushSuccess && (
                  <p className="text-xs text-emerald-400">{pushSuccess}</p>
                )}
              </section>

              {/* Theme selector */}
              <section aria-labelledby="theme-section-title">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[var(--accent)]" />
                  <h3
                    id="theme-section-title"
                    className="text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Motyw aplikacji
                  </h3>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Wybierz wariant ciemnego motywu — zapisuje się automatycznie.
                </p>

                <div className="mt-3 space-y-2.5" role="radiogroup" aria-label="Motyw ciemny">
                  {themes.map((option) => {
                    const isSelected = theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setTheme(option.id);
                          toast.info(`Aktywowano motyw ${option.name}`);
                        }}
                        className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                          isSelected
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 p-1.5"
                            style={{ backgroundColor: option.bgHex }}
                          >
                            <div
                              className="flex h-full w-full items-end justify-end rounded-md p-1"
                              style={{ backgroundColor: option.cardHex }}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: option.accentHex }}
                              />
                            </div>
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {option.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {option.description}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Minimalist Footer */}
            <footer className="shrink-0 border-t border-[var(--border-subtle)] px-5 py-3.5 text-center safe-bottom">
              <Watermark />
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
