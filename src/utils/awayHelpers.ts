import type {
  AwayChecklistItem,
  FamilyTripState,
  HouseholdEmergencyInfo,
  JarBringItem,
  PackingItem,
} from '../types/synclife';
import type { DirectPantryInput } from '../services/syncLifeFirestore';

export const DEFAULT_AWAY_CHECKLIST: AwayChecklistItem[] = [
  { id: 'away_windows', label: 'Okna zamknięte', checked: false },
  {
    id: 'away_appliances',
    label: 'Piekarnik / płyta / żelazko wyłączone',
    checked: false,
  },
  {
    id: 'away_cat_food',
    label: 'Świeża woda i zapas karmy dla kota',
    checked: false,
  },
  { id: 'away_litter', label: 'Kuweta czysta', checked: false },
  { id: 'away_trash', label: 'Śmieci wyniesione', checked: false },
  { id: 'away_lights', label: 'Światła i listwy zgaszone', checked: false },
  {
    id: 'away_door',
    label: 'Drzwi zamknięte na dwa zamki',
    checked: false,
  },
];

export function buildDefaultAwayChecklist(): AwayChecklistItem[] {
  return DEFAULT_AWAY_CHECKLIST.map((item) => ({ ...item }));
}

export function isAwayChecklistComplete(items: AwayChecklistItem[]): boolean {
  return items.length > 0 && items.every((item) => item.checked);
}

export function resetAwayChecklist(items: AwayChecklistItem[]): AwayChecklistItem[] {
  return items.map((item) => ({ ...item, checked: false }));
}

export function buildDefaultFamilyTrip(
  primaryUid: string,
  partnerUid: string | null,
  includeDemoJars = false
): FamilyTripState {
  const secondOwner = partnerUid ?? 'shared';
  const packingItems: PackingItem[] = [
    { id: 'pack_chargers', label: 'Ładowarki', ownerUid: 'shared', checked: false },
    { id: 'pack_laptop', label: 'Laptop', ownerUid: primaryUid, checked: false },
    { id: 'pack_clothes', label: 'Ubrania', ownerUid: primaryUid, checked: false },
    { id: 'pack_cosmetics', label: 'Kosmetyczka', ownerUid: secondOwner, checked: false },
    { id: 'pack_laundry', label: 'Pranie', ownerUid: 'shared', checked: false },
    {
      id: 'pack_docs',
      label: 'Legitymacja / Dokumenty',
      ownerUid: primaryUid,
      checked: false,
    },
    { id: 'pack_meds', label: 'Leki', ownerUid: 'shared', checked: false },
  ];

  const jarItems: JarBringItem[] = includeDemoJars
    ? [
        {
          id: 'jar_rosol',
          name: 'Rosół domowy w słoiku',
          zone: 'lodowka',
          checked: true,
          syncedToPantry: false,
        },
        {
          id: 'jar_pierogi',
          name: 'Pierogi ruskie od mamy',
          zone: 'zamrazarka',
          checked: true,
          syncedToPantry: false,
        },
        {
          id: 'jar_bigos',
          name: 'Bigos w słoiku',
          zone: 'lodowka',
          checked: false,
          syncedToPantry: false,
        },
      ]
    : [];

  return {
    title: 'Weekend w domu rodzinnym',
    packingItems,
    jarItems,
  };
}

export const DEFAULT_EMERGENCY_INFO: HouseholdEmergencyInfo = {
  contacts: [
    {
      id: 'em_landlord',
      role: 'Właściciel mieszkania',
      name: 'Pan Marek Kowalczyk',
      phone: '+48 601 348 910',
      note: 'Kontakt w sprawie awarii, rozliczeń i umowy najmu',
    },
    {
      id: 'em_admin',
      role: 'Administracja / Spółdzielnia',
      name: 'Wspólnota ul. Woronicza',
      phone: '+48 22 848 90 11',
      note: 'Awarie wod-kan, prąd na klatce, domofon',
    },
    {
      id: 'em_vet',
      role: 'Całodobowy weterynarz',
      name: 'Klinika Weterynaryjna Mokotów 24h',
      phone: '+48 22 644 12 80',
      note: 'ul. Puławska 112 · dyżur 24/7',
    },
    {
      id: 'em_pharmacy',
      role: 'Całodobowa apteka',
      name: 'Apteka Całodobowa Mokotów',
      phone: '+48 22 646 21 10',
      note: 'al. Niepodległości 118 · otwarta całą dobę',
    },
  ],
  waterValveLocation:
    'Szafka pod zlewem w kuchni oraz rewizja w łazience (czerwony zawór — przekręcić w prawo)',
  fuseBoxLocation:
    'Przedpokój nad drzwiami wejściowymi (biała skrzynka z wyłącznikiem głównym)',
  insurancePolicyNumber: 'PZU Dom · Polisa OC najemcy #904812 (ważna do 01.09.2027)',
};

export function buildPantryInputsFromJars(
  jarItems: JarBringItem[]
): DirectPantryInput[] {
  return jarItems
    .filter((jar) => jar.checked && !jar.syncedToPantry && jar.name.trim().length > 0)
    .map((jar) => ({
      name: jar.name.trim().slice(0, 80),
      quantityValue: 1,
      unit: 'szt',
      zone: jar.zone,
      stockLevel: 'duzo',
      expiryDate: null,
    }));
}
