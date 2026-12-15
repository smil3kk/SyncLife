import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Cat,
  Check,
  Copy,
  Droplets,
  HeartPulse,
  MapPin,
  Minus,
  Moon,
  Pencil,
  PhoneCall,
  Plus,
  Scale,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  PetCare,
  PetCareTaskKey,
  PetHealthRecord,
  PetHealthRecordType,
  PetSupplyItem,
  PetSupplyKey,
  PetVetInfo,
  ShoppingCategory,
} from '../../types/synclife';
import type { AddShoppingOptions } from '../../pages/ShoppingPage';
import { getPetCareProgress } from '../../utils/householdLogic';
import {
  clampSupplyPercent,
  findNextUpcomingHealthRecord,
  formatDueDateCountdown,
  formatPolishDateKey,
  getLowPetSupplies,
  getShoppingPayloadForPetSupply,
  getTodayLocalDateKey,
  LOW_SUPPLY_THRESHOLD_PERCENT,
  normalizePetDailyTasks,
  percentToStockLevel,
  PET_HEALTH_RECORD_TYPES,
  sanitizeTelHref,
} from '../../utils/petCareHelpers';

interface SyncPetViewProps {
  petCare: PetCare;
  onTogglePetTask: (key: PetCareTaskKey) => void | Promise<void>;
  onUpdatePetProfile: (patch: {
    catName: string;
    weightKg: number;
  }) => void | Promise<void>;
  onUpdatePetSupplies: (supplies: PetSupplyItem[]) => void | Promise<void>;
  onUpsertHealthRecord: (record: PetHealthRecord) => void | Promise<void>;
  onDeleteHealthRecord: (recordId: string) => void | Promise<void>;
  onUpdateVetInfo: (vetInfo: PetVetInfo) => void | Promise<void>;
  onAddShoppingItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
}

const PET_TASK_ICONS: Record<PetCareTaskKey, typeof Sun> = {
  foodMorning: Sun,
  foodEvening: Moon,
  water: Droplets,
  litter: Sparkles,
};

const HEALTH_TYPE_STYLES: Record<PetHealthRecordType, string> = {
  Szczepienie: 'border-sky-400/30 bg-sky-500/12 text-sky-200',
  Odrobaczanie: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
  'Sterylizacja / Kastracja': 'border-purple-400/30 bg-purple-500/12 text-purple-200',
  Waga: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
  'Wizyta u weta': 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
};

export function SyncPetView({
  petCare,
  onTogglePetTask,
  onUpdatePetProfile,
  onUpdatePetSupplies,
  onUpsertHealthRecord,
  onDeleteHealthRecord,
  onUpdateVetInfo,
  onAddShoppingItem,
}: SyncPetViewProps) {
  const todayKey = getTodayLocalDateKey();
  const normalizedTasks = useMemo(
    () => normalizePetDailyTasks(petCare, todayKey),
    [petCare, todayKey]
  );
  const progress = useMemo(
    () => getPetCareProgress(normalizedTasks),
    [normalizedTasks]
  );

  // 1. Editable Pet Profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(petCare.petName);
  const [weightDraft, setWeightDraft] = useState(String(petCare.weightKg));
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!editingProfile) {
      setNameDraft(petCare.petName);
      setWeightDraft(String(petCare.weightKg));
    }
  }, [petCare.petName, petCare.weightKg, editingProfile]);

  // 2. Smart Supplies local slider state (for smooth dragging before Firestore commit)
  const [supplyDrafts, setSupplyDrafts] = useState<Record<PetSupplyKey, number>>(() => ({
    wetFood: petCare.supplies.find((s) => s.key === 'wetFood')?.percent ?? 80,
    dryFood: petCare.supplies.find((s) => s.key === 'dryFood')?.percent ?? 80,
    litter: petCare.supplies.find((s) => s.key === 'litter')?.percent ?? 80,
  }));
  const [addedSupplyKeys, setAddedSupplyKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSupplyDrafts({
      wetFood: petCare.supplies.find((s) => s.key === 'wetFood')?.percent ?? 80,
      dryFood: petCare.supplies.find((s) => s.key === 'dryFood')?.percent ?? 80,
      litter: petCare.supplies.find((s) => s.key === 'litter')?.percent ?? 80,
    });
  }, [petCare.supplies]);

  const effectiveSupplies: PetSupplyItem[] = useMemo(
    () =>
      petCare.supplies.map((item) => {
        const percent = clampSupplyPercent(supplyDrafts[item.key] ?? item.percent);
        return {
          ...item,
          percent,
          stockLevel: percentToStockLevel(percent),
        };
      }),
    [petCare.supplies, supplyDrafts]
  );

  const lowSupplies = useMemo(
    () => getLowPetSupplies(effectiveSupplies),
    [effectiveSupplies]
  );

  // 3. Health Book form state (Add / Edit)
  const [showHealthForm, setShowHealthForm] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [recordType, setRecordType] = useState<PetHealthRecordType>('Wizyta u weta');
  const [recordTitle, setRecordTitle] = useState('');
  const [recordDate, setRecordDate] = useState(todayKey);
  const [recordNextDue, setRecordNextDue] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [recordError, setRecordError] = useState<string | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);

  const nextUpcomingHealth = useMemo(
    () => findNextUpcomingHealthRecord(petCare.healthRecords, todayKey),
    [petCare.healthRecords, todayKey]
  );

  // 4. Vet Quick Card edit state
  const [editingVet, setEditingVet] = useState(false);
  const [vetClinicDraft, setVetClinicDraft] = useState(petCare.vetInfo.clinicName);
  const [vetPhoneDraft, setVetPhoneDraft] = useState(petCare.vetInfo.phone);
  const [vetAddressDraft, setVetAddressDraft] = useState(petCare.vetInfo.address);
  const [vetPatientDraft, setVetPatientDraft] = useState(petCare.vetInfo.patientNumber);
  const [savingVet, setSavingVet] = useState(false);
  const [copiedVetPhone, setCopiedVetPhone] = useState(false);

  useEffect(() => {
    if (!editingVet) {
      setVetClinicDraft(petCare.vetInfo.clinicName);
      setVetPhoneDraft(petCare.vetInfo.phone);
      setVetAddressDraft(petCare.vetInfo.address);
      setVetPatientDraft(petCare.vetInfo.patientNumber);
    }
  }, [petCare.vetInfo, editingVet]);

  // Handlers
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    const parsedWeight = Number(weightDraft.replace(',', '.'));
    if (!trimmed) {
      setProfileError('Wpisz imię kota.');
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 50) {
      setProfileError('Podaj poprawną wagę w kilogramach (np. 4,6).');
      return;
    }

    setProfileError(null);
    setSavingProfile(true);
    try {
      await onUpdatePetProfile({
        catName: trimmed.slice(0, 50),
        weightKg: Math.round(parsedWeight * 100) / 100,
      });
      setEditingProfile(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const commitSupplies = (nextPercents: Record<PetSupplyKey, number>) => {
    const nextList: PetSupplyItem[] = petCare.supplies.map((item) => {
      const percent = clampSupplyPercent(nextPercents[item.key] ?? item.percent);
      return {
        ...item,
        percent,
        stockLevel: percentToStockLevel(percent),
      };
    });
    void onUpdatePetSupplies(nextList);
  };

  const handleStepSupply = (key: PetSupplyKey, delta: number) => {
    const current = supplyDrafts[key] ?? 50;
    const nextVal = clampSupplyPercent(current + delta);
    const nextPercents = { ...supplyDrafts, [key]: nextVal };
    setSupplyDrafts(nextPercents);
    commitSupplies(nextPercents);
  };

  const handlePushLowSupplyToShopping = async (supply: PetSupplyItem) => {
    const payload = getShoppingPayloadForPetSupply(supply);
    await onAddShoppingItem(payload.name, payload.quantity, payload.category, {
      quantityValue: payload.quantityValue,
      unit: payload.unit,
      storeHint: payload.storeHint,
      priority: payload.priority,
      isFood: payload.isFood,
    });
    setAddedSupplyKeys((prev) => ({ ...prev, [supply.key]: true }));
    window.setTimeout(() => {
      setAddedSupplyKeys((prev) => ({ ...prev, [supply.key]: false }));
    }, 3000);
  };

  const openNewHealthRecordForm = () => {
    setEditingRecordId(null);
    setRecordType('Wizyta u weta');
    setRecordTitle('');
    setRecordDate(todayKey);
    setRecordNextDue('');
    setRecordNotes('');
    setRecordError(null);
    setShowHealthForm(true);
  };

  const openEditHealthRecordForm = (rec: PetHealthRecord) => {
    setEditingRecordId(rec.id);
    setRecordType(rec.type);
    setRecordTitle(rec.title);
    setRecordDate(rec.date);
    setRecordNextDue(rec.nextDueDate ?? '');
    setRecordNotes(rec.notes);
    setRecordError(null);
    setShowHealthForm(true);
  };

  const handleSaveHealthRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = recordTitle.trim();
    if (!trimmedTitle) {
      setRecordError('Wpisz tytuł wpisu (np. Szczepienie Purevax, Tabletka Milprazon).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(recordDate)) {
      setRecordError('Wybierz poprawną datę wizyty lub zabiegu.');
      return;
    }
    if (recordNextDue.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(recordNextDue.trim())) {
      setRecordError('Podaj poprawną datę kolejnego terminu lub zostaw pole puste.');
      return;
    }

    setRecordError(null);
    setSavingRecord(true);
    try {
      const nextRecord: PetHealthRecord = {
        id:
          editingRecordId ??
          `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: recordType,
        title: trimmedTitle.slice(0, 120),
        date: recordDate,
        nextDueDate: recordNextDue.trim() ? recordNextDue.trim() : null,
        notes: recordNotes.trim().slice(0, 600),
      };
      await onUpsertHealthRecord(nextRecord);
      setShowHealthForm(false);
      setEditingRecordId(null);
    } finally {
      setSavingRecord(false);
    }
  };

  const handleSaveVetInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVet(true);
    try {
      await onUpdateVetInfo({
        clinicName: vetClinicDraft.trim() || 'Klinika weterynaryjna',
        phone: vetPhoneDraft.trim(),
        address: vetAddressDraft.trim(),
        patientNumber: vetPatientDraft.trim(),
      });
      setEditingVet(false);
    } finally {
      setSavingVet(false);
    }
  };

  const handleCopyVetPhone = async () => {
    if (!petCare.vetInfo.phone) return;
    try {
      await navigator.clipboard.writeText(petCare.vetInfo.phone);
    } catch {
      // Clipboard fallback ignored outside HTTPS
    }
    setCopiedVetPhone(true);
    window.setTimeout(() => setCopiedVetPhone(false), 2200);
  };

  const telHref = sanitizeTelHref(petCare.vetInfo.phone);

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* 1. PET PROFILE HEADER                                             */}
      {/* ================================================================= */}
      <section
        aria-label="Profil kota"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
      >
        {!editingProfile ? (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Cat className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-lg font-semibold text-[var(--text-primary)]">
                    {petCare.petName}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                    <Scale className="h-3 w-3 text-[var(--accent)]" />
                    {petCare.weightKg.toLocaleString('pl-PL', {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 2,
                    })}{' '}
                    kg
                  </span>
                </div>

                {/* Quick summary badges */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      progress.completed === progress.total
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    Dziś: {progress.completed}/{progress.total} zadań
                  </span>

                  {lowSupplies.length > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      Kończy się: {lowSupplies.map((s) => s.name).join(', ')}
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-medium text-emerald-300">
                      Zapasy w normie
                    </span>
                  )}

                  {nextUpcomingHealth && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[var(--text-secondary)]">
                      <CalendarClock className="h-3 w-3 text-[var(--accent)]" />
                      {nextUpcomingHealth.record.type}: {nextUpcomingHealth.countdown.label}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setProfileError(null);
                setEditingProfile(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Edytuj profil</span>
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Edycja profilu kota
              </h3>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                aria-label="Zamknij edycję profilu"
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label
                  htmlFor="pet-profile-name"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Imię kota
                </label>
                <input
                  id="pet-profile-name"
                  type="text"
                  maxLength={50}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="np. Mruczek"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-5">
                <label
                  htmlFor="pet-profile-weight"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Aktualna waga (kg)
                </label>
                <input
                  id="pet-profile-weight"
                  type="text"
                  inputMode="decimal"
                  value={weightDraft}
                  onChange={(e) => setWeightDraft(e.target.value)}
                  placeholder="np. 4.6"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {profileError && (
              <p role="alert" className="text-xs text-rose-400">
                {profileError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
              >
                {savingProfile ? 'Zapisywanie...' : 'Zapisz profil'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* ================================================================= */}
      {/* 2. DAILY LIVE STATUS TILES (auto-resetting daily, synced 1:1)     */}
      {/* ================================================================= */}
      <section
        aria-labelledby="syncpet-daily-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3
              id="syncpet-daily-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Dzisiejsza opieka ({progress.completed}/{progress.total})
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Auto-reset o północy · dotknięcie wysyła powiadomienie partnerowi
            </p>
          </div>
          <span className="shrink-0 font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {formatPolishDateKey(todayKey)}
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3">
          {normalizedTasks.map((task) => {
            const Icon = PET_TASK_ICONS[task.key];
            return (
              <motion.button
                key={task.key}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => void onTogglePetTask(task.key)}
                aria-pressed={task.completed}
                className={`flex min-h-[108px] flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                  task.completed
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className={`h-5 w-5 ${
                      task.completed
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  />
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      task.completed
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                        : 'border-[var(--border-strong)] text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                </div>

                <div className="mt-3 min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {task.label}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    {task.completed
                      ? `${task.completedBy ?? 'Zrobione'} · ${task.completedAt ?? 'teraz'}`
                      : task.subtitle}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. SMART SUPPLIES SLIDERS ("Zapasy dla kota")                     */}
      {/* ================================================================= */}
      <section
        aria-labelledby="syncpet-supplies-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3
              id="syncpet-supplies-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Zapasy dla kota
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Przesuń suwak po otwarciu paczki — poniżej {LOW_SUPPLY_THRESHOLD_PERCENT}% włączy się alert
            </p>
          </div>
        </div>

        {/* Red Low-Supply Alert Banner (<20%) */}
        <AnimatePresence>
          {lowSupplies.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="rounded-2xl border border-rose-500/40 bg-rose-500/12 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-200">
                    Niski poziom zapasów dla {petCare.petName}!
                  </p>
                  <p className="mt-0.5 text-xs text-rose-200/80">
                    Poniżej {LOW_SUPPLY_THRESHOLD_PERCENT}%:{' '}
                    {lowSupplies.map((s) => `${s.name} (${s.percent}%)`).join(', ')}.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {lowSupplies.map((supply) => {
                  const isAdded = Boolean(addedSupplyKeys[supply.key]);
                  return (
                    <button
                      key={supply.key}
                      type="button"
                      onClick={() => void handlePushLowSupplyToShopping(supply)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isAdded
                          ? 'border border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                          : 'bg-rose-500 text-white hover:bg-rose-400'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Dodano „{supply.name}” na listę!</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Dodaj „{supply.name}” do listy zakupów</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3 Interactive Percentage Sliders */}
        <div className="space-y-3.5">
          {effectiveSupplies.map((supply) => {
            const isLow = supply.percent < LOW_SUPPLY_THRESHOLD_PERCENT;
            const isMid = !isLow && supply.percent < 50;

            return (
              <div
                key={supply.key}
                className={`rounded-2xl border p-3.5 transition-colors ${
                  isLow
                    ? 'border-rose-500/35 bg-rose-500/6'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {supply.name}
                    </span>
                    {isLow && (
                      <span className="shrink-0 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                        Kończy się
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      isLow
                        ? 'text-rose-400'
                        : isMid
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {supply.percent}%
                  </span>
                </div>

                {/* Progress bar + interactive range slider + quick steppers */}
                <div className="mt-3 flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label={`Zmniejsz zapas: ${supply.name}`}
                    onClick={() => handleStepSupply(supply.key, -10)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>

                  <div className="relative flex-1 min-w-0">
                    <label htmlFor={`supply-slider-${supply.key}`} className="sr-only">
                      Poziom zapasu: {supply.name}
                    </label>
                    <input
                      id={`supply-slider-${supply.key}`}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={supply.percent}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSupplyDrafts((prev) => ({ ...prev, [supply.key]: val }));
                      }}
                      onMouseUp={() => commitSupplies(supplyDrafts)}
                      onTouchEnd={() => commitSupplies(supplyDrafts)}
                      onKeyUp={() => commitSupplies(supplyDrafts)}
                      onBlur={() => commitSupplies(supplyDrafts)}
                      className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent)]"
                    />
                  </div>

                  <button
                    type="button"
                    aria-label={`Zwiększ zapas: ${supply.name}`}
                    onClick={() => handleStepSupply(supply.key, 10)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. CAT HEALTH BOOK ("Książeczka zdrowia") + VET QUICK CARD        */}
      {/* ================================================================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Health Book (7 cols on lg) */}
        <section
          aria-labelledby="syncpet-health-heading"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <HeartPulse className="h-4 w-4" />
              </div>
              <div>
                <h3
                  id="syncpet-health-heading"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  Książeczka zdrowia
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Szczepienia, odrobaczanie, waga i wizyty
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openNewHealthRecordForm}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj wpis</span>
            </button>
          </div>

          {/* Add / Edit Health Record Form */}
          <AnimatePresence>
            {showHealthForm && (
              <motion.form
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                onSubmit={(e) => void handleSaveHealthRecord(e)}
                className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/85 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {editingRecordId ? 'Edytuj wpis w książeczce' : 'Nowy wpis w książeczce'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowHealthForm(false)}
                    aria-label="Zamknij formularz wpisu"
                    className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="health-type"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Rodzaj wpisu
                    </label>
                    <select
                      id="health-type"
                      value={recordType}
                      onChange={(e) =>
                        setRecordType(e.target.value as PetHealthRecordType)
                      }
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {PET_HEALTH_RECORD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="health-title"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Tytuł / preparat
                    </label>
                    <input
                      id="health-title"
                      type="text"
                      maxLength={120}
                      value={recordTitle}
                      onChange={(e) => {
                        setRecordTitle(e.target.value);
                        if (recordError) setRecordError(null);
                      }}
                      placeholder="np. Milprazon, Purevax RCP, Kontrola"
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="health-date"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Data wykonania
                    </label>
                    <input
                      id="health-date"
                      type="date"
                      value={recordDate}
                      onChange={(e) => setRecordDate(e.target.value)}
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="health-next-due"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Następny termin (opcjonalnie)
                    </label>
                    <input
                      id="health-next-due"
                      type="date"
                      value={recordNextDue}
                      onChange={(e) => setRecordNextDue(e.target.value)}
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="health-notes"
                    className="mb-1 block text-xs text-[var(--text-secondary)]"
                  >
                    Notatki (opcjonalnie)
                  </label>
                  <textarea
                    id="health-notes"
                    rows={2}
                    maxLength={600}
                    value={recordNotes}
                    onChange={(e) => setRecordNotes(e.target.value)}
                    placeholder="np. Dawka, zalecenia weterynarza, samopoczucie po wizycie..."
                    className="w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                {recordError && (
                  <p role="alert" className="text-xs text-rose-400">
                    {recordError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHealthForm(false)}
                    className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={savingRecord}
                    className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                  >
                    {savingRecord ? 'Zapisywanie...' : 'Zapisz wpis'}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Health Records List */}
          {petCare.healthRecords.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-6 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Brak wpisów w książeczce zdrowia
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Dodaj ostatnie szczepienie, odrobaczanie lub kontrolę wagi, aby pilnować terminów.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {petCare.healthRecords.map((rec) => {
                const countdown = formatDueDateCountdown(rec.nextDueDate, todayKey);
                return (
                  <li
                    key={rec.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${HEALTH_TYPE_STYLES[rec.type]}`}
                          >
                            {rec.type}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            {formatPolishDateKey(rec.date)}
                          </span>
                          {countdown && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                countdown.tone === 'overdue'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : countdown.tone === 'soon'
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              <CalendarClock className="h-2.5 w-2.5" />
                              {countdown.label}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                          {rec.title}
                        </p>
                        {rec.nextDueDate && (
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            Kolejny termin:{' '}
                            <span className="font-mono tabular-nums">
                              {formatPolishDateKey(rec.nextDueDate)}
                            </span>
                          </p>
                        )}
                        {rec.notes && (
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {rec.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditHealthRecordForm(rec)}
                          aria-label={`Edytuj wpis ${rec.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteHealthRecord(rec.id)}
                          aria-label={`Usuń wpis ${rec.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Vet Quick Card (5 cols on lg) */}
        <section
          aria-labelledby="syncpet-vet-heading"
          className="h-fit rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Stethoscope className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3
                  id="syncpet-vet-heading"
                  className="truncate text-sm font-semibold text-[var(--text-primary)]"
                >
                  Weterynarz — szybki kontakt
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Zawsze pod ręką w razie nagłej sytuacji
                </p>
              </div>
            </div>

            {!editingVet && (
              <button
                type="button"
                onClick={() => setEditingVet(true)}
                aria-label="Edytuj dane weterynarza"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!editingVet ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {petCare.vetInfo.clinicName || 'Nie wpisano nazwy kliniki'}
                </p>
                {petCare.vetInfo.address && (
                  <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>{petCare.vetInfo.address}</span>
                  </p>
                )}
                {petCare.vetInfo.phone && (
                  <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    {petCare.vetInfo.phone}
                  </p>
                )}
                {petCare.vetInfo.patientNumber && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Nr kartoteki: {petCare.vetInfo.patientNumber}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {telHref ? (
                  <a
                    href={telHref}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>Zadzwoń do kliniki</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingVet(true)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Dodaj numer telefonu weta</span>
                  </button>
                )}

                {petCare.vetInfo.phone && (
                  <button
                    type="button"
                    onClick={() => void handleCopyVetPhone()}
                    aria-label="Kopiuj numer weterynarza"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {copiedVetPhone ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Skopiowano</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        <span>Kopiuj</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSaveVetInfo(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="vet-clinic-name"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Nazwa lecznicy / weterynarza
                </label>
                <input
                  id="vet-clinic-name"
                  type="text"
                  maxLength={120}
                  value={vetClinicDraft}
                  onChange={(e) => setVetClinicDraft(e.target.value)}
                  placeholder="np. Klinika Weterynaryjna Mokotów 24h"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="vet-phone"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Telefon
                </label>
                <input
                  id="vet-phone"
                  type="tel"
                  maxLength={40}
                  value={vetPhoneDraft}
                  onChange={(e) => setVetPhoneDraft(e.target.value)}
                  placeholder="np. +48 22 644 12 80"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="vet-address"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Adres kliniki
                </label>
                <input
                  id="vet-address"
                  type="text"
                  maxLength={200}
                  value={vetAddressDraft}
                  onChange={(e) => setVetAddressDraft(e.target.value)}
                  placeholder="np. ul. Puławska 112, Warszawa"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="vet-patient"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Nr kartoteki / chipa (opcjonalnie)
                </label>
                <input
                  id="vet-patient"
                  type="text"
                  maxLength={60}
                  value={vetPatientDraft}
                  onChange={(e) => setVetPatientDraft(e.target.value)}
                  placeholder="np. #4821"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingVet(false)}
                  className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={savingVet}
                  className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                >
                  {savingVet ? 'Zapisywanie...' : 'Zapisz dane'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
