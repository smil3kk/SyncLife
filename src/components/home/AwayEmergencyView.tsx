import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  Droplet,
  PackageCheck,
  Pencil,
  PhoneCall,
  Plane,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Trash2,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AwayChecklistItem,
  EmergencyContactCard,
  FamilyTripState,
  HouseholdEmergencyInfo,
  JarBringItem,
  PackingItem,
  UserProfile,
} from '../../types/synclife';
import type { DirectPantryInput } from '../../services/syncLifeFirestore';
import {
  buildPantryInputsFromJars,
  isAwayChecklistComplete,
  resetAwayChecklist,
} from '../../utils/awayHelpers';
import { sanitizeTelHref } from '../../utils/petCareHelpers';

type AwaySubTab = 'away' | 'family-trip' | 'emergency';

interface AwayEmergencyViewProps {
  partners: UserProfile[];
  currentUserId: string;
  awayModeActive: boolean;
  awayChecklist: AwayChecklistItem[];
  onUpdateAwayState: (payload: {
    awayModeActive?: boolean;
    awayChecklist?: AwayChecklistItem[];
  }) => void | Promise<void>;
  onConfirmSafeDeparture: (
    awayChecklist: AwayChecklistItem[]
  ) => void | Promise<void>;
  familyTrip: FamilyTripState;
  onUpdateFamilyTrip: (trip: FamilyTripState) => void | Promise<void>;
  onUpsertPantryItems: (items: DirectPantryInput[]) => Promise<number>;
  emergencyInfo: HouseholdEmergencyInfo;
  onUpdateEmergencyInfo: (info: HouseholdEmergencyInfo) => void | Promise<void>;
}

const SUB_TABS: { id: AwaySubTab; label: string; shortLabel: string }[] = [
  { id: 'away', label: 'Tryb Wyjazd', shortLabel: 'Wyjazd' },
  {
    id: 'family-trip',
    label: 'Wyjazd do domu rodzinnego',
    shortLabel: 'Dom rodzinny',
  },
  { id: 'emergency', label: 'Karta Awaryjna', shortLabel: 'Awaria' },
];

export function AwayEmergencyView({
  partners,
  currentUserId,
  awayModeActive,
  awayChecklist,
  onUpdateAwayState,
  onConfirmSafeDeparture,
  familyTrip,
  onUpdateFamilyTrip,
  onUpsertPantryItems,
  emergencyInfo,
  onUpdateEmergencyInfo,
}: AwayEmergencyViewProps) {
  const [subTab, setSubTab] = useState<AwaySubTab>('away');

  // Sub-tab 1: Tryb Wyjazd state
  const [newAwayPoint, setNewAwayPoint] = useState('');
  const [confirmingAway, setConfirmingAway] = useState(false);
  const [departureConfirmedToast, setDepartureConfirmedToast] = useState(false);

  // Sub-tab 2: Wyjazd do domu rodzinnego state
  const [editingTripTitle, setEditingTripTitle] = useState(false);
  const [tripTitleDraft, setTripTitleDraft] = useState(familyTrip.title);
  const [packingFilter, setPackingFilter] = useState<'all' | string>('all');
  const [newPackingLabel, setNewPackingLabel] = useState('');
  const [newPackingOwner, setNewPackingOwner] = useState<string>(currentUserId);
  const [newJarName, setNewJarName] = useState('');
  const [newJarZone, setNewJarZone] = useState<'lodowka' | 'zamrazarka'>('lodowka');
  const [syncingJars, setSyncingJars] = useState(false);
  const [jarsSyncedToast, setJarsSyncedToast] = useState<string | null>(null);

  // Sub-tab 3: Karta Awaryjna state
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactDraft, setContactDraft] = useState<EmergencyContactCard | null>(
    null
  );
  const [copiedContactId, setCopiedContactId] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [waterValveDraft, setWaterValveDraft] = useState(
    emergencyInfo.waterValveLocation
  );
  const [fuseBoxDraft, setFuseBoxDraft] = useState(emergencyInfo.fuseBoxLocation);
  const [policyDraft, setPolicyDraft] = useState(
    emergencyInfo.insurancePolicyNumber
  );

  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partner = partners.find((p) => p.id !== currentUserId) ?? null;

  const awayCompletedCount = awayChecklist.filter((i) => i.checked).length;
  const allAwayChecked = isAwayChecklistComplete(awayChecklist);

  const filteredPackingItems = useMemo(() => {
    if (packingFilter === 'all') return familyTrip.packingItems;
    return familyTrip.packingItems.filter((item) => item.ownerUid === packingFilter);
  }, [familyTrip.packingItems, packingFilter]);

  const jarsReadyToSync = useMemo(
    () => buildPantryInputsFromJars(familyTrip.jarItems),
    [familyTrip.jarItems]
  );

  // --- Sub-tab 1 Handlers ---
  const handleToggleAwayItem = (id: string) => {
    const next = awayChecklist.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item
    );
    void onUpdateAwayState({ awayChecklist: next });
  };

  const handleAddAwayItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAwayPoint.trim();
    if (!trimmed) return;
    const next: AwayChecklistItem[] = [
      ...awayChecklist,
      {
        id: `away_${Date.now()}`,
        label: trimmed.slice(0, 160),
        checked: false,
      },
    ];
    void onUpdateAwayState({ awayChecklist: next });
    setNewAwayPoint('');
  };

  const handleRemoveAwayItem = (id: string) => {
    const next = awayChecklist.filter((item) => item.id !== id);
    void onUpdateAwayState({ awayChecklist: next });
  };

  const handleConfirmSafeExit = async () => {
    if (!allAwayChecked) return;
    setConfirmingAway(true);
    try {
      await onConfirmSafeDeparture(awayChecklist);
      setDepartureConfirmedToast(true);
      window.setTimeout(() => setDepartureConfirmedToast(false), 4000);
    } finally {
      setConfirmingAway(false);
    }
  };

  const handleResetAway = () => {
    void onUpdateAwayState({
      awayModeActive: false,
      awayChecklist: resetAwayChecklist(awayChecklist),
    });
    setDepartureConfirmedToast(false);
  };

  // --- Sub-tab 2 Handlers ---
  const getOwnerLabel = (ownerUid: string): string => {
    if (ownerUid === 'shared') return 'Wspólne';
    if (ownerUid === currentUserId) return currentUser?.firstName ?? 'Ty';
    if (partner && ownerUid === partner.id) return partner.firstName;
    return 'Wspólne';
  };

  const handleSaveTripTitle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tripTitleDraft.trim() || 'Weekend w domu rodzinnym';
    void onUpdateFamilyTrip({ ...familyTrip, title: trimmed });
    setEditingTripTitle(false);
  };

  const handleTogglePackingItem = (id: string) => {
    const nextPacking = familyTrip.packingItems.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item
    );
    void onUpdateFamilyTrip({ ...familyTrip, packingItems: nextPacking });
  };

  const handleAddPackingItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPackingLabel.trim();
    if (!trimmed) return;
    const nextItem: PackingItem = {
      id: `pack_${Date.now()}`,
      label: trimmed.slice(0, 120),
      ownerUid: newPackingOwner,
      checked: false,
    };
    void onUpdateFamilyTrip({
      ...familyTrip,
      packingItems: [...familyTrip.packingItems, nextItem],
    });
    setNewPackingLabel('');
  };

  const handleRemovePackingItem = (id: string) => {
    void onUpdateFamilyTrip({
      ...familyTrip,
      packingItems: familyTrip.packingItems.filter((item) => item.id !== id),
    });
  };

  const handleAddJarItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newJarName.trim();
    if (!trimmed) return;
    const nextJar: JarBringItem = {
      id: `jar_${Date.now()}`,
      name: trimmed.slice(0, 100),
      zone: newJarZone,
      checked: true,
      syncedToPantry: false,
    };
    void onUpdateFamilyTrip({
      ...familyTrip,
      jarItems: [nextJar, ...familyTrip.jarItems],
    });
    setNewJarName('');
  };

  const handleToggleJarItem = (id: string) => {
    const nextJars = familyTrip.jarItems.map((jar) =>
      jar.id === id ? { ...jar, checked: !jar.checked } : jar
    );
    void onUpdateFamilyTrip({ ...familyTrip, jarItems: nextJars });
  };

  const handleRemoveJarItem = (id: string) => {
    void onUpdateFamilyTrip({
      ...familyTrip,
      jarItems: familyTrip.jarItems.filter((jar) => jar.id !== id),
    });
  };

  const handleSyncJarsToPantry = async () => {
    if (jarsReadyToSync.length === 0) return;
    setSyncingJars(true);
    try {
      const count = await onUpsertPantryItems(jarsReadyToSync);
      const nextJars = familyTrip.jarItems.map((jar) =>
        jar.checked ? { ...jar, syncedToPantry: true } : jar
      );
      await onUpdateFamilyTrip({ ...familyTrip, jarItems: nextJars });
      setJarsSyncedToast(
        `Wrzucono ${count} ${count === 1 ? 'pozycję' : 'pozycje'} prosto do Spiżarni (pantry_items)!`
      );
      window.setTimeout(() => setJarsSyncedToast(null), 3500);
    } finally {
      setSyncingJars(false);
    }
  };

  // --- Sub-tab 3 Handlers ---
  const handleCopyPhone = async (contact: EmergencyContactCard) => {
    if (!contact.phone) return;
    try {
      await navigator.clipboard.writeText(contact.phone);
    } catch {
      // Ignore clipboard fallback
    }
    setCopiedContactId(contact.id);
    window.setTimeout(() => {
      setCopiedContactId((prev) => (prev === contact.id ? null : prev));
    }, 2200);
  };

  const handleSaveContactEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactDraft) return;
    const nextContacts = emergencyInfo.contacts.map((c) =>
      c.id === contactDraft.id ? contactDraft : c
    );
    void onUpdateEmergencyInfo({ ...emergencyInfo, contacts: nextContacts });
    setEditingContactId(null);
    setContactDraft(null);
  };

  const handleSaveLocationNotes = (e: React.FormEvent) => {
    e.preventDefault();
    void onUpdateEmergencyInfo({
      ...emergencyInfo,
      waterValveLocation: waterValveDraft.trim(),
      fuseBoxLocation: fuseBoxDraft.trim(),
      insurancePolicyNumber: policyDraft.trim(),
    });
    setEditingNotes(false);
  };

  return (
    <div className="space-y-5">
      {/* Top 3-way Sub-tab Segmented Control */}
      <div
        role="tablist"
        aria-label="Sekcje Trybu Wyjazd i Awaria"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
      >
        {SUB_TABS.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[42px] rounded-xl px-2 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: TRYB WYJAZD (APARTMENT SAFETY CHECKLIST)               */}
      {/* ================================================================= */}
      {subTab === 'away' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    awayModeActive
                      ? 'bg-emerald-500/18 text-emerald-300'
                      : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  }`}
                >
                  {awayModeActive ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <Plane className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Checklista przed wyjazdem ({awayCompletedCount}/{awayChecklist.length})
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {awayModeActive
                      ? 'Tryb Wyjazd aktywny — mieszkanie bezpiecznie zamknięte'
                      : 'Odhaczcie wspólnie wszystkie punkty przed wyjściem'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetAway}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Resetuj przed kolejnym wyjazdem</span>
              </button>
            </div>

            {/* Progress Bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <motion.div
                initial={{ width: 0 }}
                animate={{
                  width: `${
                    awayChecklist.length > 0
                      ? Math.round((awayCompletedCount / awayChecklist.length) * 100)
                      : 0
                  }%`,
                }}
                className={`h-full rounded-full ${
                  allAwayChecked ? 'bg-emerald-400' : 'bg-[var(--accent)]'
                }`}
              />
            </div>

            {departureConfirmedToast && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Mieszkanie bezpiecznie zamknięte! Wysłano powiadomienie do{' '}
                  {partner?.firstName ?? 'partnera'}.
                </span>
              </div>
            )}

            {/* Shared Live Checklist */}
            <ul className="divide-y divide-[var(--border-subtle)]">
              {awayChecklist.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={item.checked}
                    onClick={() => handleToggleAwayItem(item.id)}
                    className="flex min-h-[50px] flex-1 items-center gap-3 py-2 text-left min-w-0"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        item.checked
                          ? 'border-emerald-400 bg-emerald-400 text-[#0A0A0C]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    <span
                      className={`text-sm ${
                        item.checked
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveAwayItem(item.id)}
                    aria-label={`Usuń punkt ${item.label}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            {/* Add Custom Safety Point */}
            <form onSubmit={handleAddAwayItem} className="flex gap-2 pt-1">
              <label htmlFor="away-custom-item" className="sr-only">
                Dodaj własny punkt wyjazdowy
              </label>
              <input
                id="away-custom-item"
                type="text"
                maxLength={160}
                value={newAwayPoint}
                onChange={(e) => setNewAwayPoint(e.target.value)}
                placeholder="Dodaj własny punkt (np. Podlać kwiatki, Wyłączyć bojler)..."
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newAwayPoint.trim()}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj</span>
              </button>
            </form>

            {/* Prominent Emerald "Potwierdź bezpieczne wyjście" Button */}
            <button
              type="button"
              disabled={!allAwayChecked || confirmingAway}
              onClick={() => void handleConfirmSafeExit()}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                allAwayChecked
                  ? 'bg-emerald-500 text-[#04140B] shadow-lg shadow-emerald-950/40 hover:bg-emerald-400'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-60 cursor-not-allowed'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {confirmingAway
                  ? 'Wysyłanie potwierdzenia...'
                  : allAwayChecked
                    ? 'Potwierdź bezpieczne wyjście'
                    : `Odhacz jeszcze ${awayChecklist.length - awayCompletedCount} pkt, aby potwierdzić wyjście`}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: WYJAZD DO DOMU RODZINNEGO (PACKING & JARS)             */}
      {/* ================================================================= */}
      {subTab === 'family-trip' && (
        <div className="space-y-5">
          {/* Editable Trip Header */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
            {!editingTripTitle ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
                      {familyTrip.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Pakowanie z podziałem na osoby oraz lista słoików z domu
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTripTitleDraft(familyTrip.title);
                    setEditingTripTitle(true);
                  }}
                  aria-label="Edytuj nazwę wyjazdu"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveTripTitle} className="flex gap-2">
                <input
                  type="text"
                  maxLength={100}
                  value={tripTitleDraft}
                  onChange={(e) => setTripTitleDraft(e.target.value)}
                  className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] shrink-0 rounded-xl bg-[var(--accent-solid)] px-4 text-xs font-semibold text-[var(--accent-solid-text)]"
                >
                  Zapisz
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTripTitle(false)}
                  className="min-h-[42px] shrink-0 rounded-xl border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-secondary)]"
                >
                  Anuluj
                </button>
              </form>
            )}
          </section>

          {/* "Do spakowania" split by partner + Wspólne */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Do spakowania (
                {familyTrip.packingItems.filter((i) => i.checked).length}/
                {familyTrip.packingItems.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  void onUpdateFamilyTrip({
                    ...familyTrip,
                    packingItems: familyTrip.packingItems.map((i) => ({
                      ...i,
                      checked: false,
                    })),
                  })
                }
                className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Odznacz wszystko
              </button>
            </div>

            {/* Owner Filter Pills */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {[
                { id: 'all', label: 'Wszystkie' },
                {
                  id: currentUserId,
                  label: `${currentUser?.firstName ?? 'Ty'} (Ty)`,
                },
                ...(partner
                  ? [{ id: partner.id, label: partner.firstName }]
                  : []),
                { id: 'shared', label: 'Wspólne' },
              ].map((pill) => {
                const active = packingFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setPackingFilter(pill.id)}
                    className={`min-h-[34px] shrink-0 rounded-xl border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <ul className="divide-y divide-[var(--border-subtle)]">
              {filteredPackingItems.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={item.checked}
                    onClick={() => handleTogglePackingItem(item.id)}
                    className="flex min-h-[48px] flex-1 items-center justify-between gap-2 py-2 text-left min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                          item.checked
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </span>
                      <span
                        className={`truncate text-sm ${
                          item.checked
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {item.ownerUid === 'shared' ? (
                        <Users className="h-2.5 w-2.5 text-[var(--accent)]" />
                      ) : (
                        <User className="h-2.5 w-2.5 text-[var(--accent)]" />
                      )}
                      {getOwnerLabel(item.ownerUid)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemovePackingItem(item.id)}
                    aria-label={`Usuń ${item.label}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <form
              onSubmit={handleAddPackingItem}
              className="grid gap-2 pt-1 sm:grid-cols-12"
            >
              <input
                type="text"
                maxLength={120}
                value={newPackingLabel}
                onChange={(e) => setNewPackingLabel(e.target.value)}
                placeholder="Dopisz rzecz do spakowania..."
                className="min-h-[40px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] sm:col-span-6"
              />
              <select
                aria-label="Dla kogo rzecz"
                value={newPackingOwner}
                onChange={(e) => setNewPackingOwner(e.target.value)}
                className="min-h-[40px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] sm:col-span-3"
              >
                <option value={currentUserId}>
                  {currentUser?.firstName ?? 'Ty'}
                </option>
                {partner && <option value={partner.id}>{partner.firstName}</option>}
                <option value="shared">Wspólne</option>
              </select>
              <button
                type="submit"
                disabled={!newPackingLabel.trim()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[var(--accent-solid)] px-3 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-40 sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj</span>
              </button>
            </form>
          </section>

          {/* "Przywozimy z domu (Słoiki i zapasy)" -> 1-tap sync to pantry_items */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Przywozimy z domu (Słoiki i zapasy)
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Zaznacz przywiezione obiady od rodziców i wrzuć 1 kliknięciem do Spiżarni (Lodówka / Zamrażarka), żeby niczego nie dublować na zakupach!
              </p>
            </div>

            {jarsSyncedToast && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{jarsSyncedToast}</span>
              </div>
            )}

            <form
              onSubmit={handleAddJarItem}
              className="grid gap-2 sm:grid-cols-12"
            >
              <input
                type="text"
                maxLength={100}
                value={newJarName}
                onChange={(e) => setNewJarName(e.target.value)}
                placeholder="np. Rosół w słoiku, Pierogi od mamy, Domowe dżemy..."
                className="min-h-[42px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] sm:col-span-6"
              />
              <div className="grid grid-cols-2 gap-1.5 sm:col-span-4">
                <button
                  type="button"
                  onClick={() => setNewJarZone('lodowka')}
                  className={`min-h-[42px] rounded-xl border px-2 text-xs font-medium ${
                    newJarZone === 'lodowka'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  Lodówka
                </button>
                <button
                  type="button"
                  onClick={() => setNewJarZone('zamrazarka')}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-medium ${
                    newJarZone === 'zamrazarka'
                      ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Snowflake className="h-3 w-3" />
                  <span>Zamrażarka</span>
                </button>
              </div>
              <button
                type="submit"
                disabled={!newJarName.trim()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[var(--accent-solid)] px-3 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-40 sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj</span>
              </button>
            </form>

            {familyTrip.jarItems.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-4 text-center text-xs text-[var(--text-secondary)]">
                Brak wpisanych słoików — dopisz domowe zapasy przed powrotem do mieszkania.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {familyTrip.jarItems.map((jar) => (
                  <li key={jar.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={jar.checked}
                      onClick={() => handleToggleJarItem(jar.id)}
                      className="flex min-h-[48px] flex-1 items-center justify-between gap-2 py-2 text-left min-w-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                            jar.checked
                              ? 'border-emerald-400 bg-emerald-400 text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                        <span className="truncate text-sm text-[var(--text-primary)]">
                          {jar.name}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {jar.zone === 'zamrazarka' ? 'Zamrażarka' : 'Lodówka'}
                        </span>
                        {jar.syncedToPantry && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            W spiżarni
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveJarItem(jar.id)}
                      aria-label={`Usuń ${jar.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              disabled={jarsReadyToSync.length === 0 || syncingJars}
              onClick={() => void handleSyncJarsToPantry()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <PackageCheck className="h-4 w-4" />
              <span>
                {syncingJars
                  ? 'Zapisywanie w spiżarni...'
                  : jarsReadyToSync.length > 0
                    ? `Wrzuć przywiezione do spiżarni (${jarsReadyToSync.length})`
                    : 'Zaznacz słoiki, aby wrzucić do spiżarni'}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: KARTA AWARYJNA (`households/{id}.emergencyInfo`)       */}
      {/* ================================================================= */}
      {subTab === 'emergency' && (
        <div className="space-y-5">
          {/* 4 Editable Emergency Contact Cards with 1-tap tel: buttons */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Kontakty awaryjne (1 dotknięcie = połączenie)
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              {emergencyInfo.contacts.map((contact) => {
                const isEditing = editingContactId === contact.id && contactDraft;
                const tel = sanitizeTelHref(contact.phone);

                if (isEditing) {
                  return (
                    <form
                      key={contact.id}
                      onSubmit={handleSaveContactEdit}
                      className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[var(--accent)]">
                          {contactDraft.role}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContactId(null);
                            setContactDraft(null);
                          }}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={120}
                        value={contactDraft.name}
                        onChange={(e) =>
                          setContactDraft({ ...contactDraft, name: e.target.value })
                        }
                        placeholder="Nazwa / Imię i nazwisko"
                        className="min-h-[38px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                      />
                      <input
                        type="tel"
                        maxLength={40}
                        value={contactDraft.phone}
                        onChange={(e) =>
                          setContactDraft({ ...contactDraft, phone: e.target.value })
                        }
                        placeholder="Telefon (np. +48 601 ...)"
                        className="min-h-[38px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                      />
                      <input
                        type="text"
                        maxLength={240}
                        value={contactDraft.note}
                        onChange={(e) =>
                          setContactDraft({ ...contactDraft, note: e.target.value })
                        }
                        placeholder="Adres / godziny / notatka"
                        className="min-h-[38px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContactId(null);
                            setContactDraft(null);
                          }}
                          className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-secondary)]"
                        >
                          Anuluj
                        </button>
                        <button
                          type="submit"
                          className="min-h-[34px] rounded-lg bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-[var(--accent-solid-text)]"
                        >
                          Zapisz
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <article
                    key={contact.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[var(--accent)]">
                          {contact.role}
                        </p>
                        <h4 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                          {contact.name || 'Nie uzupełniono'}
                        </h4>
                        {contact.phone && (
                          <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                            {contact.phone}
                          </p>
                        )}
                        {contact.note && (
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {contact.note}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingContactId(contact.id);
                          setContactDraft({ ...contact });
                        }}
                        aria-label={`Edytuj kontakt: ${contact.role}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                      {tel && (
                        <a
                          href={tel}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] hover:opacity-90"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          <span>Zadzwoń</span>
                        </a>
                      )}
                      {contact.phone && (
                        <button
                          type="button"
                          onClick={() => void handleCopyPhone(contact)}
                          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                        >
                          {copiedContactId === contact.id ? (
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
                  </article>
                );
              })}
            </div>
          </section>

          {/* Apartment Critical Locations & Insurance Policy */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Ważne punkty w mieszkaniu i polisa
                </h3>
              </div>
              {!editingNotes && (
                <button
                  type="button"
                  onClick={() => {
                    setWaterValveDraft(emergencyInfo.waterValveLocation);
                    setFuseBoxDraft(emergencyInfo.fuseBoxLocation);
                    setPolicyDraft(emergencyInfo.insurancePolicyNumber);
                    setEditingNotes(true);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Pencil className="h-3 w-3 text-[var(--accent)]" />
                  <span>Edytuj</span>
                </button>
              )}
            </div>

            {!editingNotes ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <Droplet className="h-3.5 w-3.5" />
                    <span>Główny zawór wody</span>
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {emergencyInfo.waterValveLocation || 'Nie uzupełniono'}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Zap className="h-3.5 w-3.5" />
                    <span>Skrzynka bezpieczników</span>
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {emergencyInfo.fuseBoxLocation || 'Nie uzupełniono'}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Numer polisy mieszkaniowej</span>
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {emergencyInfo.insurancePolicyNumber || 'Nie uzupełniono'}
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveLocationNotes} className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Główny zawór wody (gdzie jest?)
                  </span>
                  <input
                    type="text"
                    maxLength={240}
                    value={waterValveDraft}
                    onChange={(e) => setWaterValveDraft(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Skrzynka bezpieczników (gdzie jest?)
                  </span>
                  <input
                    type="text"
                    maxLength={240}
                    value={fuseBoxDraft}
                    onChange={(e) => setFuseBoxDraft(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Numer polisy mieszkaniowej
                  </span>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyDraft}
                    onChange={(e) => setPolicyDraft(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingNotes(false)}
                    className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs text-[var(--text-secondary)]"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-4 text-xs font-semibold text-[var(--accent-solid-text)]"
                  >
                    Zapisz informacje
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
