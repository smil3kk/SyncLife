import React, { useState } from 'react';
import {
  ArrowLeft,
  Cat,
  Check,
  Copy,
  Gauge,
  Package,
  PhoneCall,
  Plane,
  Plus,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type {
  AwayChecklistItem,
  Chore,
  EmergencyContact,
  MeterReading,
  PantryItem,
  PetCare,
  PetCareTaskKey,
} from '../types/synclife';
import { getPetCareProgress } from '../utils/householdLogic';

// TODO (Antigravity): Connect to Firestore collections `petCare`, `pantryItems`, `chores`, `meterReadings`, and `households/{id}` (awayMode & emergencyContacts)

type HubSectionId =
  | 'cat-zone'
  | 'pantry'
  | 'cleaning'
  | 'meters'
  | 'away-mode'
  | 'emergency';

interface HomePetPageProps {
  petCare: PetCare;
  onTogglePetTask: (key: PetCareTaskKey) => void;
  pantryItems: PantryItem[];
  onAdjustPantry: (id: string, delta: number) => void;
  onPushPantryToShopping: (itemName: string) => void;
  chores: Chore[];
  onToggleChore: (id: string) => void;
  meterReadings: MeterReading[];
  onAddMeterReading: (utility: MeterReading['utility'], value: number) => void;
  awayModeActive: boolean;
  onToggleAwayMode: () => void;
  awayChecklist: AwayChecklistItem[];
  onToggleAwayItem: (id: string) => void;
  emergencyContacts: EmergencyContact[];
}

export function HomePetPage({
  petCare,
  onTogglePetTask,
  pantryItems,
  onAdjustPantry,
  onPushPantryToShopping,
  chores,
  onToggleChore,
  meterReadings,
  onAddMeterReading,
  awayModeActive,
  onToggleAwayMode,
  awayChecklist,
  onToggleAwayItem,
  emergencyContacts,
}: HomePetPageProps) {
  const [activeSection, setActiveSection] = useState<HubSectionId | null>(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [pushedPantryId, setPushedPantryId] = useState<string | null>(null);

  // Meter reading quick form state
  const [meterUtility, setMeterUtility] = useState<MeterReading['utility']>('Prąd');
  const [meterValue, setMeterValue] = useState('');
  const [meterError, setMeterError] = useState('');

  const petProgress = getPetCareProgress(petCare.tasks);
  const lowPantryCount = pantryItems.filter((p) => p.level !== 'dużo').length;
  const openChoresCount = chores.filter((c) => !c.completed).length;

  const hubTiles: {
    id: HubSectionId;
    title: string;
    subtitle: string;
    icon: typeof Cat;
  }[] = [
    {
      id: 'cat-zone',
      title: 'Strefa Kota',
      subtitle: `${petCare.petName} · ${petProgress.completed}/${petProgress.total} dzisiaj`,
      icon: Cat,
    },
    {
      id: 'pantry',
      title: 'Spiżarnia',
      subtitle:
        lowPantryCount > 0 ? `${lowPantryCount} produkty na wyczerpaniu` : 'Zapasy w normie',
      icon: Package,
    },
    {
      id: 'cleaning',
      title: 'Sprzątanie',
      subtitle:
        openChoresCount > 0 ? `${openChoresCount} zadania do zrobienia` : 'Wszystko czyste',
      icon: Sparkles,
    },
    {
      id: 'meters',
      title: 'Liczniki',
      subtitle: `Ostatni odczyt · ${meterReadings[0]?.recordedAt ?? '—'}`,
      icon: Gauge,
    },
    {
      id: 'away-mode',
      title: 'Tryb Wyjazd',
      subtitle: awayModeActive ? 'Aktywny · lista wyjazdowa' : 'Wyłączony · checklista',
      icon: Plane,
    },
    {
      id: 'emergency',
      title: 'Karta Awaryjna',
      subtitle: 'Weterynarz, właściciel, administracja',
      icon: PhoneCall,
    },
  ];

  const handleCopyPhone = async (contact: EmergencyContact) => {
    try {
      await navigator.clipboard.writeText(contact.phone);
    } catch {
      // Clipboard fallback ignored in non-HTTPS contexts
    }
    setCopiedPhoneId(contact.id);
    window.setTimeout(() => {
      setCopiedPhoneId((prev) => (prev === contact.id ? null : prev));
    }, 2000);
  };

  const handleMeterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(meterValue.replace(',', '.'));
    if (!meterValue.trim() || Number.isNaN(numeric) || numeric <= 0) {
      setMeterError('Podaj poprawny stan licznika większy od zera.');
      return;
    }
    setMeterError('');
    onAddMeterReading(meterUtility, numeric);
    setMeterValue('');
  };

  // Main Hub Grid
  if (!activeSection) {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-sm text-[var(--text-secondary)]">
            Centrum zarządzania mieszkaniem i opieką nad {petCare.petName === 'Mruczek' ? 'Mruczkiem' : petCare.petName}.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-3 lg:gap-4">
          {hubTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <motion.button
                key={tile.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveSection(tile.id)}
                className="flex min-h-[144px] flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:border-[var(--border-strong)] sm:p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Icon className="h-5 w-5" />
                </div>

                <div className="mt-4">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                    {tile.title}
                  </h2>
                  <p className="mt-1 text-xs leading-snug text-[var(--text-secondary)]">
                    {tile.subtitle}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  }

  const activeTileMeta = hubTiles.find((t) => t.id === activeSection);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveSection(null)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Wróć</span>
        </button>
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {activeTileMeta?.title}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Dom i Kot</p>
        </div>
      </div>

      {/* Sub-view 1: Strefa Kota */}
      {activeSection === 'cat-zone' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Profil · {petCare.petName}
            </h3>
            <dl className="divide-y divide-[var(--border-subtle)] text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--text-secondary)]">Opis</dt>
                <dd className="font-medium text-[var(--text-primary)]">{petCare.breed}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--text-secondary)]">Aktualna waga</dt>
                <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {petCare.weightKg} kg
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--text-secondary)]">Ostatnia wizyta u weterynarza</dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {petCare.lastVetVisit}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--text-secondary)]">Kolejne odrobaczanie</dt>
                <dd className="font-mono text-[var(--accent)] tabular-nums">
                  {petCare.nextDeworming}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Dzisiejsza opieka ({petProgress.completed}/{petProgress.total})
            </h3>
            <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
              {petCare.tasks.map((task) => (
                <li key={task.key}>
                  <button
                    type="button"
                    onClick={() => onTogglePetTask(task.key)}
                    aria-pressed={task.completed}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {task.label}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {task.completed
                          ? `${task.completedBy ?? 'Zrobione'} · ${task.completedAt ?? 'teraz'}`
                          : task.subtitle}
                      </p>
                    </div>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                        task.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                          : 'border-[var(--border-strong)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Sub-view 2: Spiżarnia */}
      {activeSection === 'pantry' && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {pantryItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.name}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Stan: {item.level} · {item.updatedAt}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                  {item.quantity} {item.unit}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Zmniejsz ilość: ${item.name}`}
                    onClick={() => onAdjustPantry(item.id, -1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm font-semibold text-[var(--text-primary)]"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    aria-label={`Zwiększ ilość: ${item.name}`}
                    onClick={() => onAdjustPantry(item.id, 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm font-semibold text-[var(--text-primary)]"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onPushPantryToShopping(item.name);
                    setPushedPantryId(item.id);
                    window.setTimeout(() => setPushedPantryId(null), 2000);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{pushedPantryId === item.id ? 'Dodano!' : 'Na listę'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sub-view 3: Sprzątanie */}
      {activeSection === 'cleaning' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {chores.map((chore) => (
              <li key={chore.id}>
                <button
                  type="button"
                  onClick={() => onToggleChore(chore.id)}
                  aria-pressed={chore.completed}
                  className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left"
                >
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        chore.completed
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {chore.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {chore.frequency} · {chore.assignedToName} · ostatnio: {chore.lastDoneAt ?? '—'}
                    </p>
                  </div>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                      chore.completed
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                        : 'border-[var(--border-strong)] text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sub-view 4: Liczniki */}
      {activeSection === 'meters' && (
        <div className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            {meterReadings.map((reading) => {
              const delta = Math.round((reading.value - reading.previousValue) * 10) / 10;
              return (
                <div
                  key={reading.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                >
                  <p className="text-xs text-[var(--text-secondary)]">{reading.utility}</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                    {reading.value}{' '}
                    <span className="text-xs font-normal text-[var(--text-secondary)]">
                      {reading.unit}
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                    +{delta} {reading.unit} od poprzedniego · {reading.recordedAt}
                  </p>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleMeterSubmit}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
          >
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Zapisz nowy odczyt
            </h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label htmlFor="meter-utility" className="sr-only">
                  Medium
                </label>
                <select
                  id="meter-utility"
                  value={meterUtility}
                  onChange={(e) => setMeterUtility(e.target.value as MeterReading['utility'])}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)]"
                >
                  <option value="Prąd">Prąd (kWh)</option>
                  <option value="Woda zimna">Woda zimna (m³)</option>
                  <option value="Woda ciepła">Woda ciepła (m³)</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="meter-value" className="sr-only">
                  Nowy stan licznika
                </label>
                <input
                  id="meter-value"
                  type="text"
                  inputMode="decimal"
                  value={meterValue}
                  onChange={(e) => {
                    setMeterValue(e.target.value);
                    if (meterError) setMeterError('');
                  }}
                  placeholder="Np. 4910.5"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <button
                type="submit"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] sm:col-span-3"
              >
                <Plus className="h-4 w-4" />
                <span>Zapisz</span>
              </button>
            </div>
            {meterError && (
              <p role="alert" className="mt-2 text-xs text-rose-400">
                {meterError}
              </p>
            )}
          </form>
        </div>
      )}

      {/* Sub-view 5: Tryb Wyjazd */}
      {activeSection === 'away-mode' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Tryb Wyjazd {awayModeActive ? '· Aktywny' : '· Wyłączony'}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Wspólna lista kontrolna przed dłuższym wyjazdem z mieszkania.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleAwayMode}
              aria-pressed={awayModeActive}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                awayModeActive
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {awayModeActive ? 'Wyłącz tryb' : 'Aktywuj tryb'}
            </button>
          </div>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {awayChecklist.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onToggleAwayItem(item.id)}
                    aria-pressed={item.checked}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <span
                      className={`text-sm ${
                        item.checked
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </span>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                        item.checked
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                          : 'border-[var(--border-strong)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Sub-view 6: Karta Awaryjna */}
      {activeSection === 'emergency' && (
        <div className="space-y-3.5">
          {emergencyContacts.map((contact) => (
            <article
              key={contact.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
            >
              <div>
                <p className="text-xs text-[var(--accent)]">{contact.label}</p>
                <h3 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {contact.name}
                </h3>
                <p className="mt-1 font-mono text-sm text-[var(--text-primary)] tabular-nums">
                  {contact.phone}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{contact.note}</p>
              </div>

              <button
                type="button"
                onClick={() => handleCopyPhone(contact)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                {copiedPhoneId === contact.id ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--accent)]" />
                    <span>Skopiowano</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Kopiuj numer</span>
                  </>
                )}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
