import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cat,
  Gauge,
  Home,
  Package,
  Plane,
  Sparkles,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type {
  AwayChecklistItem,
  Chore,
  FamilyTripState,
  HouseholdEmergencyInfo,
  MonthlyMeterReading,
  MoveInChecklistItem,
  MoveInIssueEntry,
  PantryItem,
  PetCare,
  PetCareTaskKey,
  PetHealthRecord,
  PetSupplyItem,
  PetVetInfo,
  ShoppingCategory,
  UserProfile,
  UtilityRates,
} from '../types/synclife';
import type { AddShoppingOptions } from './ShoppingPage';
import { ViewSkeleton } from '../components/common/ViewSkeleton';

const SyncPetView = lazy(() =>
  import('../components/home/SyncPetView').then((m) => ({ default: m.SyncPetView }))
);
const PantryAIView = lazy(() =>
  import('../components/home/PantryAIView').then((m) => ({ default: m.PantryAIView }))
);
const ChoresView = lazy(() =>
  import('../components/home/ChoresView').then((m) => ({ default: m.ChoresView }))
);
const MetersView = lazy(() =>
  import('../components/home/MetersView').then((m) => ({ default: m.MetersView }))
);
const AwayEmergencyView = lazy(() =>
  import('../components/home/AwayEmergencyView').then((m) => ({
    default: m.AwayEmergencyView,
  }))
);
const MoveInHelperView = lazy(() =>
  import('../components/home/MoveInHelperView').then((m) => ({
    default: m.MoveInHelperView,
  }))
);
import type { NewWishlistItemPayload } from '../components/shopping/ApartmentWishlistView';
import type {
  AddMoveInEntryPayload,
  DirectPantryInput,
  NewChorePayload,
  PantryItemPatch,
  SaveMonthlyMeterPayload,
} from '../services/syncLifeFirestore';
import { getPetCareProgress } from '../utils/householdLogic';
import {
  getLowPetSupplies,
  normalizePetDailyTasks,
} from '../utils/petCareHelpers';
import { getExpiringSoonPantryItems } from '../utils/pantryHelpers';
import { calculateCleanlinessScore } from '../utils/choresHelpers';
import {
  computeMonthlyConsumptionHistory,
  formatPolishMonthShort,
} from '../utils/metersHelpers';

export type HubSectionId =
  | 'syncpet'
  | 'pantry-ai'
  | 'cleaning'
  | 'meters'
  | 'away-emergency'
  | 'moving-interior';

interface HomePetPageProps {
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
  pantryItems: PantryItem[];
  onAddPantryItem: (item: DirectPantryInput) => void | Promise<unknown>;
  onUpdatePantryItem: (id: string, patch: PantryItemPatch) => void | Promise<void>;
  onDeletePantryItem: (id: string) => void | Promise<void>;
  onOpenBarcodeScanner?: () => void;
  initialSection?: HubSectionId | null;
  onConsumeInitialSection?: () => void;
  chores: Chore[];
  choresLoaded?: boolean;
  partners: UserProfile[];
  currentUserId: string;
  onCompleteChore: (id: string) => void | Promise<void>;
  onAddChore: (payload: NewChorePayload) => void | Promise<void>;
  onDeleteChore: (id: string) => void | Promise<void>;
  onSeedDefaultChores: () => void | Promise<void>;
  monthlyMeters: MonthlyMeterReading[];
  utilityRates: UtilityRates;
  onSaveMonthlyMeter: (payload: SaveMonthlyMeterPayload) => void | Promise<void>;
  onDeleteMonthlyMeter: (monthId: string) => void | Promise<void>;
  onUploadMeterPhoto: (month: string, file: File) => Promise<string>;
  onUpdateUtilityRates: (rates: UtilityRates) => void | Promise<void>;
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
  moveInChecklist: MoveInChecklistItem[];
  onUpdateMoveInChecklist: (
    checklist: MoveInChecklistItem[]
  ) => void | Promise<void>;
  moveInEntries: MoveInIssueEntry[];
  onAddMoveInEntry: (payload: AddMoveInEntryPayload) => void | Promise<void>;
  onDeleteMoveInEntry: (entryId: string) => void | Promise<void>;
  onUploadMoveInPhoto: (file: File) => Promise<string>;
  onAddWishlistItem: (payload: NewWishlistItemPayload) => void | Promise<void>;
  onNavigateShopping?: () => void;
}

export function HomePetPage({
  petCare,
  onTogglePetTask,
  onUpdatePetProfile,
  onUpdatePetSupplies,
  onUpsertHealthRecord,
  onDeleteHealthRecord,
  onUpdateVetInfo,
  onAddShoppingItem,
  pantryItems,
  onAddPantryItem,
  onUpdatePantryItem,
  onDeletePantryItem,
  onOpenBarcodeScanner,
  initialSection,
  onConsumeInitialSection,
  chores,
  choresLoaded,
  partners,
  currentUserId,
  onCompleteChore,
  onAddChore,
  onDeleteChore,
  onSeedDefaultChores,
  monthlyMeters,
  utilityRates,
  onSaveMonthlyMeter,
  onDeleteMonthlyMeter,
  onUploadMeterPhoto,
  onUpdateUtilityRates,
  awayModeActive,
  awayChecklist,
  onUpdateAwayState,
  onConfirmSafeDeparture,
  familyTrip,
  onUpdateFamilyTrip,
  onUpsertPantryItems,
  emergencyInfo,
  onUpdateEmergencyInfo,
  moveInChecklist,
  onUpdateMoveInChecklist,
  moveInEntries,
  onAddMoveInEntry,
  onDeleteMoveInEntry,
  onUploadMoveInPhoto,
  onAddWishlistItem,
  onNavigateShopping,
}: HomePetPageProps) {
  const [activeSection, setActiveSection] = useState<HubSectionId | null>(
    initialSection ?? null
  );

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      onConsumeInitialSection?.();
    }
  }, [initialSection, onConsumeInitialSection]);

  const normalizedPetTasks = useMemo(() => normalizePetDailyTasks(petCare), [petCare]);
  const petProgress = useMemo(
    () => getPetCareProgress(normalizedPetTasks),
    [normalizedPetTasks]
  );
  const lowCatSupplies = useMemo(
    () => getLowPetSupplies(petCare.supplies),
    [petCare.supplies]
  );

  const lowPantryCount = pantryItems.filter((p) => p.stockLevel !== 'duzo').length;
  const expiringPantryCount = useMemo(
    () => getExpiringSoonPantryItems(pantryItems).length,
    [pantryItems]
  );
  const cleanliness = useMemo(() => calculateCleanlinessScore(chores), [chores]);
  const latestMeterUsage = useMemo(() => {
    const history = computeMonthlyConsumptionHistory(monthlyMeters, utilityRates);
    return history.length > 0 ? history[history.length - 1] : null;
  }, [monthlyMeters, utilityRates]);
  const movingDoneCount = moveInChecklist.filter((m) => m.done).length;

  const hubTiles: {
    id: HubSectionId;
    title: string;
    subtitle: string;
    badge?: string;
    badgeTone?: 'alert' | 'accent' | 'neutral';
    icon: typeof Cat;
  }[] = [
    {
      id: 'syncpet',
      title: 'Strefa Kota (SyncPet)',
      subtitle: `${petCare.petName} · ${petProgress.completed}/${petProgress.total} dzisiaj`,
      badge:
        lowCatSupplies.length > 0
          ? `Niski zapas (${lowCatSupplies.length})`
          : `${petCare.weightKg} kg`,
      badgeTone: lowCatSupplies.length > 0 ? 'alert' : 'accent',
      icon: Cat,
    },
    {
      id: 'pantry-ai',
      title: 'Spiżarnia i Lodówka AI',
      subtitle:
        expiringPantryCount > 0
          ? `${expiringPantryCount} prod. blisko końca terminu`
          : lowPantryCount > 0
            ? `${lowPantryCount} prod. kończy się lub brak`
            : 'Zsynchronizowane z PulseForge',
      badge:
        expiringPantryCount > 0
          ? `Termin (${expiringPantryCount})`
          : `${pantryItems.length} poz.`,
      badgeTone: expiringPantryCount > 0 ? 'alert' : 'accent',
      icon: Package,
    },
    {
      id: 'cleaning',
      title: 'Sprzątanie',
      subtitle:
        cleanliness.dueTodayCount > 0
          ? `${cleanliness.dueTodayCount} zadania na dziś · rotacja`
          : 'Mieszkanie lśni czystością',
      badge: `${cleanliness.percent}%`,
      badgeTone: cleanliness.dueTodayCount > 0 ? 'accent' : 'neutral',
      icon: Sparkles,
    },
    {
      id: 'meters',
      title: 'Liczniki i Media',
      subtitle: latestMeterUsage
        ? latestMeterUsage.hasHighUsageWarning
          ? 'Uwaga: zużycie wyższe o ponad 20%'
          : `Ostatni odczyt · ${formatPolishMonthShort(latestMeterUsage.reading.month)}`
        : 'Dodaj pierwszy odczyt mediów',
      badge: latestMeterUsage?.hasHighUsageWarning
        ? 'Alert +20%'
        : latestMeterUsage?.estimatedCostPln !== null && latestMeterUsage
          ? `~${Math.round(latestMeterUsage.estimatedCostPln)} zł`
          : `${monthlyMeters.length} mies.`,
      badgeTone: latestMeterUsage?.hasHighUsageWarning ? 'alert' : 'neutral',
      icon: Gauge,
    },
    {
      id: 'away-emergency',
      title: 'Tryb Wyjazd i Awaria',
      subtitle: awayModeActive
        ? 'Tryb wyjazdowy aktywny'
        : 'Checklista + kontakty awaryjne',
      badge: awayModeActive
        ? 'Aktywny'
        : `${emergencyInfo.contacts.length} kontakty`,
      badgeTone: awayModeActive ? 'accent' : 'neutral',
      icon: Plane,
    },
    {
      id: 'moving-interior',
      title: 'Przeprowadzka i Wnętrze',
      subtitle: `Odbiór ${movingDoneCount}/${moveInChecklist.length} · AI Pomysł na kąt`,
      badge: `${moveInEntries.length} dowody`,
      badgeTone: 'neutral',
      icon: Home,
    },
  ];

  // =========================================================================
  // MAIN 2-COLUMN APPLE DARK MODE HUB (6 TILES)
  // =========================================================================
  if (!activeSection) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Centrum Dom i Kot
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Mieszkanie 68 m² oraz codzienna opieka nad {petCare.petName}
            </p>
          </div>
          {lowCatSupplies.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('syncpet')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              <span>Kończy się: {lowCatSupplies[0].name}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
          {hubTiles.map((tile) => {
            const Icon = tile.icon;
            const isAlert = tile.badgeTone === 'alert';
            return (
              <motion.button
                key={tile.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveSection(tile.id)}
                className={`group flex min-h-[152px] flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 text-left transition-colors sm:p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                  isAlert
                    ? 'border-rose-500/35 hover:border-rose-400/55'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isAlert
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>

                  {tile.badge && (
                    <span
                      className={`max-w-[115px] truncate rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                        tile.badgeTone === 'alert'
                          ? 'bg-rose-500/15 text-rose-300'
                          : tile.badgeTone === 'accent'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]'
                      }`}
                    >
                      {tile.badge}
                    </span>
                  )}
                </div>

                <div className="mt-4 min-w-0">
                  <h3 className="text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-base">
                    {tile.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-snug text-[var(--text-secondary)]">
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
      {/* Sub-view Top Navigation Bar */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveSection(null)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Wróć</span>
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">
            {activeTileMeta?.title}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Dom i Kot</p>
        </div>
      </div>

      <Suspense fallback={<ViewSkeleton label="Wczytywanie modułu Dom i Kot..." />}>
        {/* SUB-VIEW 1: STREFA KOTA (SYNCPET) */}
        {activeSection === 'syncpet' && (
          <SyncPetView
            petCare={petCare}
            onTogglePetTask={onTogglePetTask}
            onUpdatePetProfile={onUpdatePetProfile}
            onUpdatePetSupplies={onUpdatePetSupplies}
            onUpsertHealthRecord={onUpsertHealthRecord}
            onDeleteHealthRecord={onDeleteHealthRecord}
            onUpdateVetInfo={onUpdateVetInfo}
            onAddShoppingItem={onAddShoppingItem}
          />
        )}

        {/* SUB-VIEW 2: SPIŻARNIA I LODÓWKA AI */}
        {activeSection === 'pantry-ai' && (
          <PantryAIView
            items={pantryItems}
            onAddPantryItem={onAddPantryItem}
            onUpdatePantryItem={onUpdatePantryItem}
            onDeletePantryItem={onDeletePantryItem}
            onAddShoppingItem={onAddShoppingItem}
            onOpenBarcodeScanner={onOpenBarcodeScanner}
          />
        )}

        {/* SUB-VIEW 3: SPRZĄTANIE */}
        {activeSection === 'cleaning' && (
          <ChoresView
            chores={chores}
            choresLoaded={choresLoaded}
            partners={partners}
            currentUserId={currentUserId}
            onCompleteChore={onCompleteChore}
            onAddChore={onAddChore}
            onDeleteChore={onDeleteChore}
            onSeedDefaultChores={onSeedDefaultChores}
          />
        )}

        {/* SUB-VIEW 4: LICZNIKI I MEDIA */}
        {activeSection === 'meters' && (
          <MetersView
            readings={monthlyMeters}
            utilityRates={utilityRates}
            onSaveReading={onSaveMonthlyMeter}
            onDeleteReading={onDeleteMonthlyMeter}
            onUploadPhoto={onUploadMeterPhoto}
            onUpdateUtilityRates={onUpdateUtilityRates}
          />
        )}

        {/* SUB-VIEW 5: TRYB WYJAZD I AWARIA */}
        {activeSection === 'away-emergency' && (
          <AwayEmergencyView
            partners={partners}
            currentUserId={currentUserId}
            awayModeActive={awayModeActive}
            awayChecklist={awayChecklist}
            onUpdateAwayState={onUpdateAwayState}
            onConfirmSafeDeparture={onConfirmSafeDeparture}
            familyTrip={familyTrip}
            onUpdateFamilyTrip={onUpdateFamilyTrip}
            onUpsertPantryItems={onUpsertPantryItems}
            emergencyInfo={emergencyInfo}
            onUpdateEmergencyInfo={onUpdateEmergencyInfo}
          />
        )}

        {/* SUB-VIEW 6: PRZEPROWADZKA I WNĘTRZE */}
        {activeSection === 'moving-interior' && (
          <MoveInHelperView
            moveInChecklist={moveInChecklist}
            onUpdateMoveInChecklist={onUpdateMoveInChecklist}
            moveInEntries={moveInEntries}
            onAddMoveInEntry={onAddMoveInEntry}
            onDeleteMoveInEntry={onDeleteMoveInEntry}
            onUploadMoveInPhoto={onUploadMoveInPhoto}
            onAddWishlistItem={onAddWishlistItem}
            onNavigateWishlist={onNavigateShopping}
          />
        )}
      </Suspense>
    </div>
  );
}
