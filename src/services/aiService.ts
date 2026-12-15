import { GoogleGenAI } from '@google/genai';
import type {
  ApartmentRoom,
  ChoreEffortPoints,
  ChoreRoom,
  ComparedProductOption,
  PantryItem,
  ShoppingCategory,
  ShoppingItem,
  ShoppingUnit,
  WeeklyBriefingCache,
  WishlistPriority,
} from '../types/synclife';
import { isFoodShoppingCategory } from '../utils/pulseForgeMapper';
import {
  autoCategorizePolishProduct,
  detectIsFoodItem,
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
} from '../utils/shoppingHelpers';
import { getTodayLocalDateKey } from '../utils/petCareHelpers';
import {
  buildLocalWeeklyBriefingFallback,
  mapPetFieldToTaskKey,
  normalizeAssistantExpenseCategory,
  normalizeAssistantScheduleCategory,
  PET_FIELD_TO_TASK_KEY,
  type AssistantParsedAction,
  type AssistantTurnResult,
  type HouseholdAiSnapshot,
} from '../utils/aiAssistantHelpers';
import {
  normalizeExamStress,
  normalizeExamType,
} from '../utils/studentLifestyleHelpers';
import { APARTMENT_ROOMS } from '../utils/wishlistHelpers';
import {
  HOUSEHOLD_STAPLE_PROMO_TARGETS,
  type CheaperSwapSuggestion,
} from '../utils/promoHelpers';
import {
  getPantryExpiryWarning,
  PANTRY_ZONE_LABELS,
  type FridgeChefFilter,
} from '../utils/pantryHelpers';
import type {
  InteriorArrangementIdea,
  InteriorSuggestedProduct,
} from '../utils/moveInHelpers';
import {
  getTomorrowLocalDateKey,
  sanitizeDailyBriefingResponse,
  sanitizeParsedCommandResponse,
  type DailyBriefingData,
  type DailyBriefingSnapshot,
  type ParsedCommandResult,
} from '../utils/aiCommandHelpers';
import {
  sanitizeMonthlyAuditResponse,
  type AnonymizedMonthlyAuditPayload,
  type MonthlyAiAuditData,
} from '../utils/fairSplitHelpers';
import {
  sanitizeMealPlanResponse,
  type GenerateMealPlanRequest,
  type MealPlanData,
} from '../utils/mealPlannerHelpers';

// ---------------------------------------------------------------------------
// Centralized Model & Strict BYOK (localStorage-only) Configuration
// ---------------------------------------------------------------------------

/**
 * Single authoritative Gemini model identifier for all SyncLife AI features.
 */
export const GEMINI_MODEL = 'gemini-4-hydrogen';

/**
 * Exclusive browser localStorage key for the user's own Gemini API key (BYOK).
 */
export const GEMINI_API_KEY_STORAGE_KEY = 'synclife_gemini_api_key';

const MIN_GEMINI_API_KEY_LENGTH = 20;
const API_KEY_CHANGE_EVENT = 'synclife:gemini-api-key-changed';

export class MissingApiKeyError extends Error {
  readonly code = 'MISSING_GEMINI_API_KEY' as const;

  constructor(
    message = 'Brak klucza Gemini API. Dodaj swój własny klucz API w Ustawieniach (BYOK), aby uruchomić funkcje AI.'
  ) {
    super(message);
    this.name = 'MissingApiKeyError';
    Object.setPrototypeOf(this, MissingApiKeyError.prototype);
  }
}

export function isMissingApiKeyError(err: unknown): err is MissingApiKeyError {
  if (err instanceof MissingApiKeyError) return true;
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return (err as { code?: unknown }).code === 'MISSING_GEMINI_API_KEY';
  }
  return false;
}

export type ApiKeyValidationResult =
  | { valid: true; key: string }
  | { valid: false; error: string };

/**
 * Validates a user-entered Gemini API key before saving to localStorage.
 * Accepts trimmed keys starting with `AQ.` or `AIza`, without whitespace,
 * and meeting a sensible minimum length.
 */
export function validateGeminiApiKey(rawKey: string): ApiKeyValidationResult {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Wklej swój klucz Gemini API z Google AI Studio.',
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: 'Klucz API nie może zawierać spacji ani znaków nowej linii.',
    };
  }
  if (!trimmed.startsWith('AQ.') && !trimmed.startsWith('AIza')) {
    return {
      valid: false,
      error:
        'Nieprawidłowy format klucza. Klucz Gemini API musi zaczynać się od „AQ.” lub „AIza”.',
    };
  }
  if (trimmed.length < MIN_GEMINI_API_KEY_LENGTH) {
    return {
      valid: false,
      error: `Klucz API jest za krótki (minimum ${MIN_GEMINI_API_KEY_LENGTH} znaków). Upewnij się, że skopiowano cały klucz.`,
    };
  }
  if (!/^[\x21-\x7E]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Klucz API zawiera niedozwolone znaki specjalne.',
    };
  }

  return { valid: true, key: trimmed };
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

function notifyApiKeyChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(API_KEY_CHANGE_EVENT));
  } catch {
    // Ignore event dispatch errors
  }
}

/**
 * Reads the user's Gemini API key exclusively from `localStorage`.
 * Never falls back to environment variables or hardcoded values.
 */
export function getStoredGeminiApiKey(): string | null {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(GEMINI_API_KEY_STORAGE_KEY);
    if (!raw) return null;
    const validation = validateGeminiApiKey(raw);
    return validation.valid ? validation.key : null;
  } catch {
    return null;
  }
}

/**
 * Returns true if a valid BYOK Gemini API key is saved in `localStorage`.
 */
export function hasStoredGeminiApiKey(): boolean {
  return getStoredGeminiApiKey() !== null;
}

/**
 * Masks an API key for safe display in UI (e.g. `AIzaSy••••••••9xYz`).
 */
export function maskGeminiApiKey(key: string | null | undefined): string {
  if (!key) return '';
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••••••${trimmed.slice(-4)}`;
}

/**
 * Validates and persists the user's Gemini API key exclusively in `localStorage`.
 */
export function saveGeminiApiKey(rawKey: string): ApiKeyValidationResult {
  const validation = validateGeminiApiKey(rawKey);
  if (!validation.valid) {
    return validation;
  }
  const storage = getSafeLocalStorage();
  if (!storage) {
    return {
      valid: false,
      error:
        'Przeglądarka blokuje zapis w localStorage. Wyłącz tryb prywatny lub zezwól na dane witryny.',
    };
  }
  try {
    storage.setItem(GEMINI_API_KEY_STORAGE_KEY, validation.key);
    notifyApiKeyChanged();
    return validation;
  } catch {
    return {
      valid: false,
      error: 'Nie udało się zapisać klucza w pamięci przeglądarki (localStorage).',
    };
  }
}

/**
 * Removes the stored Gemini API key from `localStorage`.
 */
export function clearGeminiApiKey(): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  notifyApiKeyChanged();
}

/**
 * Subscribes to same-tab and cross-tab updates of the stored Gemini API key.
 */
export function subscribeToGeminiApiKeyChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === GEMINI_API_KEY_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(API_KEY_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(API_KEY_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Returns the stored BYOK key or throws a typed `MissingApiKeyError`.
 */
export function getRequiredGeminiApiKey(): string {
  const key = getStoredGeminiApiKey();
  if (!key) {
    throw new MissingApiKeyError();
  }
  return key;
}

function createGeminiClient(overrideRawKey?: string): GoogleGenAI {
  if (overrideRawKey !== undefined) {
    const validation = validateGeminiApiKey(overrideRawKey);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    return new GoogleGenAI({ apiKey: validation.key });
  }
  const apiKey = getRequiredGeminiApiKey();
  return new GoogleGenAI({ apiKey });
}

function mapGeminiError(err: unknown, fallbackMessage: string): Error {
  if (isMissingApiKeyError(err)) {
    return err;
  }
  if (err instanceof SyntaxError) {
    return new Error(
      'Nie udało się odczytać ustrukturyzowanej odpowiedzi AI. Spróbuj ponownie.'
    );
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('UNAUTHENTICATED') ||
    msg.includes('401') ||
    msg.includes('403')
  ) {
    return new Error(
      `Twój klucz Gemini API jest nieprawidłowy, nieaktywny lub nie ma dostępu do modelu ${GEMINI_MODEL}. Sprawdź lub zmień klucz w Ustawieniach.`
    );
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new Error(
      'Przekroczono chwilowy limit zapytań Gemini API. Odczekaj chwilę i spróbuj ponownie.'
    );
  }
  if (
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.toLowerCase().includes('network')
  ) {
    return new Error(
      'Brak połączenia z serwerem Gemini API. Sprawdź internet i spróbuj ponownie.'
    );
  }
  return err instanceof Error ? err : new Error(fallbackMessage);
}

/**
 * Extracts the exact error message returned by the Gemini API / SDK without
 * masking status codes or server details behind generic fallbacks.
 */
export function extractExactGeminiApiErrorMessage(err: unknown): string {
  const tryParseJsonMessage = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: unknown; status?: unknown; code?: unknown };
        message?: unknown;
      };
      const apiErr = parsed.error;
      if (apiErr && typeof apiErr.message === 'string' && apiErr.message.trim()) {
        const codePart =
          typeof apiErr.code === 'number' || typeof apiErr.code === 'string'
            ? `${apiErr.code} `
            : '';
        const statusPart =
          typeof apiErr.status === 'string' && apiErr.status.trim()
            ? `(${apiErr.status.trim()}) `
            : '';
        return `${codePart}${statusPart}${apiErr.message.trim()}`.trim();
      }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim();
      }
    } catch {
      // Not valid JSON — return raw text below
    }
    return null;
  };

  if (err instanceof Error) {
    const raw = err.message?.trim() ?? '';
    const parsed = tryParseJsonMessage(raw);
    if (parsed) return parsed;
    if (raw) return raw;
  }

  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    if (
      typeof record.error === 'object' &&
      record.error !== null &&
      typeof (record.error as Record<string, unknown>).message === 'string'
    ) {
      const nested = (record.error as Record<string, unknown>).message as string;
      if (nested.trim()) return nested.trim();
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      const parsed = tryParseJsonMessage(record.message);
      return parsed ?? record.message.trim();
    }
    if (typeof record.statusText === 'string' && record.statusText.trim()) {
      const status = typeof record.status === 'number' ? `${record.status} ` : '';
      return `${status}${record.statusText.trim()}`.trim();
    }
  }

  if (typeof err === 'string' && err.trim()) {
    return tryParseJsonMessage(err) ?? err.trim();
  }

  return 'Nieznany błąd odpowiedzi serwera Gemini API.';
}

const TEST_KEY_TIMEOUT_MS = 15_000;

/**
 * Sends a lightweight test request to `GEMINI_MODEL` (`gemini-4-hydrogen`)
 * using the provided candidate key (or the currently stored key) to verify
 * connectivity and authorization. Always cleans up timers via try/catch/finally
 * and surfaces the exact API error message on failure.
 */
export async function testGeminiApiKey(
  candidateKey?: string
): Promise<{ ok: true; model: string }> {
  const client = createGeminiClient(candidateKey);
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new Error(
            `Przekroczono czas oczekiwania na odpowiedź serwera Gemini (${TEST_KEY_TIMEOUT_MS / 1000} s).`
          )
        );
      }, TEST_KEY_TIMEOUT_MS);
    });

    const interaction = await Promise.race([
      client.interactions.create({
        model: GEMINI_MODEL,
        input: 'Odpowiedz jednym słowem: OK',
        store: false,
      }),
      timeoutPromise,
    ]);

    if (!interaction || typeof interaction.output_text !== 'string') {
      throw new Error('Serwer Gemini API nie zwrócił poprawnej odpowiedzi tekstowej.');
    }
    return { ok: true, model: GEMINI_MODEL };
  } catch (err) {
    throw new Error(extractExactGeminiApiErrorMessage(err));
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

// ---------------------------------------------------------------------------
// Image Compression & Vision Scanner (Product / Fridge / Receipt)
// ---------------------------------------------------------------------------

export type AiScannerMode = 'product' | 'note_fridge' | 'receipt';

export interface ScannedProductItem {
  id: string;
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  isFood: boolean;
  selected: boolean;
}

export interface ScannedReceiptResult {
  storeName: string;
  totalAmountPln: number;
  date: string;
  items: ScannedProductItem[];
}

export type GeminiScanOutcome =
  | { kind: 'items'; items: ScannedProductItem[] }
  | { kind: 'receipt'; receipt: ScannedReceiptResult };

export interface CompressedImagePayload {
  base64Data: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
  sizeKb: number;
}

/**
 * Compresses a camera or gallery image client-side before sending to Gemini Vision
 * or uploading to Firebase Storage.
 */
export async function compressImageForVision(
  file: File,
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImagePayload> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Nie udało się odczytać wybranego pliku obrazu.'));
    };
    reader.onerror = () =>
      reject(new Error('Błąd odczytu zdjęcia z urządzenia.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(
        new Error(
          'Nieobsługiwany format obrazu. Wybierz zdjęcie JPG, PNG lub WebP.'
        )
      );
    el.src = dataUrl;
  });

  let width = img.naturalWidth || img.width || 800;
  let height = img.naturalHeight || img.height || 800;
  if (width > maxDimension || height > maxDimension) {
    const scale = maxDimension / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Przeglądarka nie obsługuje kompresji obrazu (Canvas 2D).');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = compressedDataUrl.indexOf(',');
  const base64Data =
    commaIdx >= 0 ? compressedDataUrl.slice(commaIdx + 1) : compressedDataUrl;
  const sizeKb = Math.max(1, Math.round((base64Data.length * 3) / 4 / 1024));

  return {
    base64Data,
    mimeType: 'image/jpeg',
    previewDataUrl: compressedDataUrl,
    sizeKb,
  };
}

function normalizeUnit(raw: unknown): ShoppingUnit {
  if (typeof raw !== 'string') return 'szt';
  const clean = raw.trim().toLowerCase();
  if (
    clean === 'szt.' ||
    clean === 'szt' ||
    clean === 'sztuk' ||
    clean === 'sztuki'
  ) {
    return 'szt';
  }
  if (clean === 'g' || clean === 'gram' || clean === 'gramy') return 'g';
  if (clean === 'kg' || clean === 'kilogram') return 'kg';
  if (clean === 'ml' || clean === 'l' || clean === 'litr') {
    return clean === 'l' || clean === 'litr' ? 'opak.' : 'ml';
  }
  if (clean.startsWith('opak')) return 'opak.';
  return (SHOPPING_UNITS as readonly string[]).includes(clean)
    ? (clean as ShoppingUnit)
    : 'szt';
}

function normalizeCategory(raw: unknown, productName: string): ShoppingCategory {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const exact = SHOPPING_CATEGORIES.find(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    if (exact) return exact;
    if (
      trimmed.toLowerCase().includes('nabiał') ||
      trimmed.toLowerCase().includes('nabial')
    ) {
      return 'Nabiał i jajka';
    }
    if (
      trimmed.toLowerCase().includes('mięso') ||
      trimmed.toLowerCase().includes('ryb')
    ) {
      return 'Mięso i ryby';
    }
    if (
      trimmed.toLowerCase().includes('warzyw') ||
      trimmed.toLowerCase().includes('owoc')
    ) {
      return 'Warzywa i owoce';
    }
    if (
      trimmed.toLowerCase().includes('pieczyw') ||
      trimmed.toLowerCase().includes('suche')
    ) {
      return 'Pieczywo i suche';
    }
    if (trimmed.toLowerCase().includes('kot')) {
      return 'Dla kota';
    }
    if (
      trimmed.toLowerCase().includes('chemi') ||
      trimmed.toLowerCase().includes('dom')
    ) {
      return 'Chemia i dom';
    }
  }
  return autoCategorizePolishProduct(productName) ?? 'Inne';
}

function sanitizeScannedItems(rawItems: unknown): ScannedProductItem[] {
  if (!Array.isArray(rawItems)) return [];
  const results: ScannedProductItem[] = [];

  rawItems.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!name) return;

    const rawQty = Number(obj.quantity);
    const quantity =
      Number.isFinite(rawQty) && rawQty > 0
        ? Math.round(rawQty * 100) / 100
        : 1;
    const unit = normalizeUnit(obj.unit);
    const category = normalizeCategory(obj.category, name);
    const isFood =
      typeof obj.isFood === 'boolean'
        ? obj.isFood
        : isFoodShoppingCategory(category);

    results.push({
      id: `scan_${Date.now()}_${index}`,
      name,
      quantity,
      unit,
      category,
      isFood,
      selected: true,
    });
  });

  return results;
}

const ITEMS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Krótka, naturalna polska nazwa produktu.',
          },
          quantity: {
            type: 'number',
            description: 'Ilość liczbowa (np. 1, 2, 500).',
          },
          unit: {
            type: 'string',
            enum: ['szt', 'g', 'kg', 'ml', 'opak.'],
          },
          category: {
            type: 'string',
            enum: [
              'Mięso i ryby',
              'Nabiał i jajka',
              'Warzywa i owoce',
              'Pieczywo i suche',
              'Dla kota',
              'Chemia i dom',
              'Inne',
            ],
          },
          isFood: {
            type: 'boolean',
            description: 'True wyłącznie dla żywności i napojów dla ludzi.',
          },
        },
        required: ['name', 'quantity', 'unit', 'category', 'isFood'],
      },
    },
  },
  required: ['items'],
};

const RECEIPT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    storeName: {
      type: 'string',
      description: 'Nazwa sklepu z paragonu (np. Biedronka, Lidl, Dino).',
    },
    totalAmountPln: {
      type: 'number',
      description: 'Łączna kwota do zapłaty w PLN (SUMA PLN).',
    },
    date: {
      type: 'string',
      description: 'Data zakupu w formacie YYYY-MM-DD.',
    },
    items: ITEMS_JSON_SCHEMA.properties.items,
  },
  required: ['storeName', 'totalAmountPln', 'date', 'items'],
};

export async function analyzeImageWithGemini(
  image: CompressedImagePayload,
  mode: AiScannerMode
): Promise<GeminiScanOutcome> {
  const client = createGeminiClient();

  const promptByMode: Record<AiScannerMode, string> = {
    product:
      'Rozpoznaj produkt (lub puste opakowanie produktu) widoczny na zdjęciu. Zwróć polską nazwę produktu do dopisania na listę zakupów, szacowaną ilość, jednostkę, dział w sklepie oraz informację czy to produkt spożywczy dla ludzi (isFood).',
    note_fridge:
      'Przeanalizuj zdjęcie ręcznej kartki z listą zakupów albo wnętrza lodówki/spiżarni. Jeśli to kartka z listą — wypisz wszystkie produkty z listy po polsku. Jeśli to wnętrze lodówki — wypisz podstawowe produkty spożywcze, których wyraźnie brakuje lub które się kończą, po polsku.',
    receipt:
      'Odczytaj polski paragon fiskalny ze sklepu. Wyciągnij nazwę sklepu (storeName), łączną kwotę SUMA PLN (totalAmountPln), datę zakupu w formacie YYYY-MM-DD (date) oraz czytelną listę kupionych produktów z rozwiniętymi polskimi nazwami (np. „Serek wiejski” zamiast skrótu z paragonu).',
  };

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: [
        { type: 'text', text: promptByMode[mode] },
        {
          type: 'image',
          data: image.base64Data,
          mime_type: image.mimeType,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: mode === 'receipt' ? RECEIPT_JSON_SCHEMA : ITEMS_JSON_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Model Gemini nie zwrócił danych ze zdjęcia. Spróbuj zrobić wyraźniejsze ujęcie.'
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    if (mode === 'receipt') {
      const storeName =
        typeof parsed.storeName === 'string' && parsed.storeName.trim()
          ? parsed.storeName.trim().slice(0, 60)
          : 'Sklep spożywczy';
      const rawTotal = Number(parsed.totalAmountPln);
      const totalAmountPln =
        Number.isFinite(rawTotal) && rawTotal >= 0
          ? Math.round(rawTotal * 100) / 100
          : 0;
      const rawDate =
        typeof parsed.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
          ? parsed.date.trim()
          : getTodayLocalDateKey();

      return {
        kind: 'receipt',
        receipt: {
          storeName,
          totalAmountPln,
          date: rawDate,
          items: sanitizeScannedItems(parsed.items),
        },
      };
    }

    return {
      kind: 'items',
      items: sanitizeScannedItems(parsed.items),
    };
  } catch (err) {
    throw mapGeminiError(
      err,
      'Wystąpił błąd podczas analizy zdjęcia przez Skaner AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// AI Deal Finder (Google Search Grounding) & Missing Apartment Essentials
// ---------------------------------------------------------------------------

export interface GroundedDealSource {
  title: string;
  url: string;
}

export interface AiDealFinderResult {
  lowestPricePln: number | null;
  storeName: string;
  verdict: string;
  sources: GroundedDealSource[];
}

function extractVerifiedGroundedUrls(
  interaction: unknown
): GroundedDealSource[] {
  const seen = new Set<string>();
  const sources: GroundedDealSource[] = [];

  const addSource = (rawUrl: unknown, rawTitle?: unknown) => {
    if (typeof rawUrl !== 'string') return;
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed) || seen.has(trimmed)) return;
    seen.add(trimmed);

    let fallbackHost = 'Oferta w sklepie';
    try {
      fallbackHost = new URL(trimmed).hostname.replace(/^www\./i, '');
    } catch {
      // Keep fallback
    }
    const title =
      typeof rawTitle === 'string' && rawTitle.trim()
        ? rawTitle.trim().slice(0, 90)
        : fallbackHost;
    sources.push({ title, url: trimmed });
  };

  if (!interaction || typeof interaction !== 'object') return sources;
  const obj = interaction as Record<string, unknown>;

  if (Array.isArray(obj.steps)) {
    for (const step of obj.steps) {
      if (!step || typeof step !== 'object') continue;
      const stepObj = step as Record<string, unknown>;
      if (Array.isArray(stepObj.content)) {
        for (const block of stepObj.content) {
          if (!block || typeof block !== 'object') continue;
          const blockObj = block as Record<string, unknown>;
          if (Array.isArray(blockObj.annotations)) {
            for (const ann of blockObj.annotations) {
              if (!ann || typeof ann !== 'object') continue;
              const annObj = ann as Record<string, unknown>;
              if (annObj.type === 'url_citation') {
                addSource(annObj.url, annObj.title);
              }
            }
          }
        }
      }
    }
  }

  const candidates = (obj as { candidates?: unknown[] }).candidates;
  if (Array.isArray(candidates)) {
    for (const cand of candidates) {
      if (!cand || typeof cand !== 'object') continue;
      const chunks = (
        cand as {
          groundingMetadata?: {
            groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
          };
        }
      ).groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const chunk of chunks) {
          if (chunk?.web?.uri) {
            addSource(chunk.web.uri, chunk.web.title);
          }
        }
      }
    }
  }

  return sources.slice(0, 8);
}

function parseJsonObjectFromText(
  rawText: string
): Record<string, unknown> | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const direct = JSON.parse(cleaned) as unknown;
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Searches Polish stores (Ceneo, Allegro, IKEA, Jysk, Media Expert, RTV Euro AGD,
 * Amazon.pl, Pepper.pl) via Gemini Google Search Grounding (`tools: [{ type: 'google_search' }]`).
 */
export async function findCheapestDealWithGemini(item: {
  name: string;
  notes?: string;
  estimatedPrice?: number;
}): Promise<AiDealFinderResult> {
  const client = createGeminiClient();
  const budgetHint =
    item.estimatedPrice && item.estimatedPrice > 0
      ? ` (nasz zakładany budżet: ok. ${item.estimatedPrice} zł)`
      : '';
  const notesHint = item.notes?.trim()
    ? ` Wymagania/notatka: ${item.notes.trim()}.`
    : '';

  const prompt = `Wyszukaj aktualne polskie oferty i ceny w PLN dla produktu: "${item.name}"${budgetHint}.${notesHint}
Przeszukaj polskie sklepy i porównywarki: Ceneo.pl, Allegro.pl, IKEA, Jysk, Media Expert, RTV Euro AGD, Amazon.pl oraz okazje na Pepper.pl.
Odpowiedz WYŁĄCZNIE jednym obiektem JSON (bez bloków markdown) w formacie:
{
  "lowestPricePln": 149.99,
  "storeName": "Nazwa sklepu z najniższą ceną",
  "verdict": "Krótki, konkretny werdykt po polsku (2-3 zdania): czy to dobra cena oraz na co uważać przed zakupem (np. koszty dostawy, wymiary, zamienniki)."
}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sources = extractVerifiedGroundedUrls(interaction);
    const rawText = interaction.output_text?.trim() ?? '';
    const parsed = parseJsonObjectFromText(rawText);

    if (parsed) {
      const priceNum = Number(parsed.lowestPricePln);
      const lowestPricePln =
        parsed.lowestPricePln !== null &&
        Number.isFinite(priceNum) &&
        priceNum > 0
          ? Math.round(priceNum * 100) / 100
          : null;
      const storeName =
        typeof parsed.storeName === 'string' && parsed.storeName.trim()
          ? parsed.storeName.trim().slice(0, 80)
          : 'Polskie sklepy online';
      const verdict =
        typeof parsed.verdict === 'string' && parsed.verdict.trim()
          ? parsed.verdict.trim().slice(0, 600)
          : 'Sprawdź zweryfikowane linki poniżej oraz porównaj cenę z dostawą.';

      return {
        lowestPricePln,
        storeName,
        verdict,
        sources,
      };
    }

    return {
      lowestPricePln: null,
      storeName: 'Wyniki z wyszukiwarki Google',
      verdict:
        rawText.slice(0, 500) ||
        'Nie udało się jednoznacznie wyodrębnić najniższej ceny — sprawdź bezpośrednie linki poniżej.',
      sources,
    };
  } catch (err) {
    throw mapGeminiError(err, 'Nie udało się wyszukać ofert przez Gemini AI.');
  }
}

export type EssentialsRoomScope = ApartmentRoom | 'Całe mieszkanie 68 m²';

export interface SuggestedApartmentEssential {
  id: string;
  name: string;
  room: ApartmentRoom;
  estimatedPrice: number;
  priority: WishlistPriority;
  reason: string;
  selected: boolean;
}

const MISSING_ESSENTIALS_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description:
              'Konkretna polska nazwa brakującego przedmiotu do mieszkania.',
          },
          room: {
            type: 'string',
            enum: [
              'Kuchnia',
              'Salon',
              'Łazienka',
              'Sypialnia',
              'Biurko / Elektronika',
              'AGD i Sprzątanie',
              'Przedpokój',
              'Balkon',
            ],
          },
          estimatedPrice: {
            type: 'number',
            description: 'Realistyczna szacunkowa cena w PLN.',
          },
          priority: {
            type: 'string',
            enum: ['Pilne', 'Średnie', 'Na później'],
          },
          reason: {
            type: 'string',
            description:
              'Krótkie (1 zdanie) praktyczne wyjaśnienie dlaczego o tym łatwo zapomnieć.',
          },
        },
        required: ['name', 'room', 'estimatedPrice', 'priority', 'reason'],
      },
    },
  },
  required: ['suggestions'],
};

export async function suggestMissingApartmentEssentialsWithGemini(
  scope: EssentialsRoomScope,
  existingItemNames: string[]
): Promise<SuggestedApartmentEssential[]> {
  const client = createGeminiClient();
  const existingNormalized = new Set(
    existingItemNames.map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const existingListText =
    existingItemNames.length > 0
      ? existingItemNames.slice(0, 60).join(', ')
      : 'brak pozycji na liście';

  const scopeText =
    scope === 'Całe mieszkanie 68 m²'
      ? 'całego mieszkania 68 m² (młoda para studencka mieszkająca razem z kotem)'
      : `pomieszczenia/strefy „${scope}” w mieszkaniu 68 m² (para studencka z kotem)`;

  const prompt = `Zaproponuj od 6 do 8 praktycznych, często zapominanych przy przeprowadzce lub urządzaniu rzeczy dla ${scopeText}.
NIE proponuj niczego, co jest już na naszej liście: [${existingListText}].
Podaj realistyczne ceny w PLN (studencki, rozsądny budżet typu IKEA / Allegro / Action / Jysk) oraz krótkie uzasadnienie po polsku.`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: MISSING_ESSENTIALS_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło listy propozycji. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as { suggestions?: unknown[] };
    if (!Array.isArray(parsed.suggestions)) return [];

    const out: SuggestedApartmentEssential[] = [];
    parsed.suggestions.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const obj = raw as Record<string, unknown>;
      const name =
        typeof obj.name === 'string' ? obj.name.trim().slice(0, 100) : '';
      if (!name || existingNormalized.has(name.toLowerCase())) return;

      const room: ApartmentRoom =
        typeof obj.room === 'string' &&
        (APARTMENT_ROOMS as readonly string[]).includes(obj.room)
          ? (obj.room as ApartmentRoom)
          : scope === 'Całe mieszkanie 68 m²'
            ? 'Salon'
            : scope;

      const priceNum = Number(obj.estimatedPrice);
      const estimatedPrice =
        Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum) : 50;

      const priority: WishlistPriority =
        obj.priority === 'Pilne' ||
        obj.priority === 'Średnie' ||
        obj.priority === 'Na później'
          ? obj.priority
          : 'Średnie';

      const reason =
        typeof obj.reason === 'string'
          ? obj.reason.trim().slice(0, 180)
          : 'Praktyczny drobiazg do nowego mieszkania.';

      out.push({
        id: `ess_${Date.now()}_${idx}`,
        name,
        room,
        estimatedPrice,
        priority,
        reason,
        selected: true,
      });
    });

    return out;
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować listy brakujących rzeczy.'
    );
  }
}

// ---------------------------------------------------------------------------
// AI Product Comparator, Promo Hunter & Smart Cart Cost Estimator
// ---------------------------------------------------------------------------

export interface AiComparisonResult {
  options: ComparedProductOption[];
  verdict: string;
  sources: GroundedDealSource[];
}

/**
 * Compares 2 or 3 competing products (names, pasted store URLs, or key specs)
 * using Gemini Google Search Grounding (`tools: [{ type: 'google_search' }]`).
 */
export async function compareProductsWithGemini(params: {
  inputs: string[];
  criteriaNote?: string;
}): Promise<AiComparisonResult> {
  const client = createGeminiClient();

  const cleanInputs = params.inputs
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (cleanInputs.length < 2) {
    throw new Error('Wpisz co najmniej 2 produkty lub linki do porównania.');
  }

  const criteriaText = params.criteriaNote?.trim()
    ? `\nNasze priorytety: "${params.criteriaNote.trim()}".`
    : '\nKontekst: młoda para studencka urządzająca mieszkanie 68 m² — liczy się świetny stosunek ceny do jakości, trwałość i niskie koszty eksploatacji.';

  const numberedOptions = cleanInputs
    .map((item, idx) => `Opcja ${idx + 1}: ${item}`)
    .join('\n');

  const prompt = `Porównaj ze sobą następujące produkty (zweryfikuj aktualne polskie ceny w PLN na Ceneo, Allegro, Media Expert, RTV Euro AGD, IKEA, Amazon.pl oraz prawdziwe opinie użytkowników):
${numberedOptions}${criteriaText}

Zwróć WYŁĄCZNIE jeden obiekt JSON (bez bloków markdown) w dokładnym formacie:
{
  "options": [
    {
      "title": "Pełna czytelna nazwa modelu / produktu",
      "estimatedPricePln": 299,
      "storeLabel": "Nazwa polskiego sklepu z dobrą ceną",
      "sourceUrl": "https://... lub null",
      "pros": ["Konkretny plus 1", "Konkretny plus 2", "Konkretny plus 3"],
      "cons": ["Konkretny minus 1", "Konkretny minus 2"],
      "isWinner": true
    }
  ],
  "verdict": "Jasny, konkretny werdykt po polsku (2-4 zdania): która opcja wygrywa dla budżetu studenckiego i dlaczego, a kiedy warto dopłacić do drugiej."
}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sources = extractVerifiedGroundedUrls(interaction);
    const rawText = interaction.output_text?.trim() ?? '';
    const parsed = parseJsonObjectFromText(rawText);

    if (parsed && Array.isArray(parsed.options) && parsed.options.length >= 2) {
      const options: ComparedProductOption[] = parsed.options
        .slice(0, 3)
        .map((raw, idx) => {
          const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<
            string,
            unknown
          >;
          const priceNum = Number(obj.estimatedPricePln);
          const inputFallbackUrl = /^https?:\/\//i.test(cleanInputs[idx] ?? '')
            ? cleanInputs[idx]
            : null;
          const rawUrl =
            typeof obj.sourceUrl === 'string' &&
            /^https?:\/\//i.test(obj.sourceUrl)
              ? obj.sourceUrl.trim()
              : inputFallbackUrl ?? sources[idx]?.url ?? null;

          return {
            title:
              typeof obj.title === 'string' && obj.title.trim()
                ? obj.title.trim().slice(0, 120)
                : cleanInputs[idx] ?? `Opcja ${idx + 1}`,
            estimatedPricePln:
              obj.estimatedPricePln !== null &&
              Number.isFinite(priceNum) &&
              priceNum > 0
                ? Math.round(priceNum * 100) / 100
                : null,
            storeLabel:
              typeof obj.storeLabel === 'string' && obj.storeLabel.trim()
                ? obj.storeLabel.trim().slice(0, 80)
                : 'Polskie sklepy',
            sourceUrl: rawUrl,
            pros: Array.isArray(obj.pros)
              ? obj.pros
                  .filter(
                    (p): p is string =>
                      typeof p === 'string' && p.trim().length > 0
                  )
                  .slice(0, 5)
              : ['Dobra dostępność w Polsce'],
            cons: Array.isArray(obj.cons)
              ? obj.cons
                  .filter(
                    (c): c is string =>
                      typeof c === 'string' && c.trim().length > 0
                  )
                  .slice(0, 4)
              : ['Sprawdź aktualny koszt dostawy'],
            isWinner: Boolean(obj.isWinner),
          };
        });

      if (!options.some((o) => o.isWinner) && options.length > 0) {
        options[0].isWinner = true;
      }

      const verdict =
        typeof parsed.verdict === 'string' && parsed.verdict.trim()
          ? parsed.verdict.trim().slice(0, 1000)
          : 'Porównaj powyższe ceny oraz plusy i minusy dopasowane do Waszego budżetu.';

      return { options, verdict, sources };
    }

    throw new Error(
      'Gemini nie zwróciło pełnej tabeli porównania — spróbuj doprecyzować nazwy modeli i kliknij ponownie.'
    );
  } catch (err) {
    throw mapGeminiError(err, 'Nie udało się przeprowadzić porównania AI.');
  }
}

export interface PromoDealCardItem {
  id: string;
  productName: string;
  storeName: string;
  promoPricePln: number | null;
  discountLabel: string;
  validityLabel: string;
  category: ShoppingCategory;
  isFood: boolean;
  quantityValue: number;
  unit: ShoppingUnit;
  sourceUrl: string | null;
}

/**
 * Hunts current promotions and leaflet offers in the couple's selected Polish stores
 * via Gemini Google Search Grounding (`tools: [{ type: 'google_search' }]`).
 */
export async function huntStorePromosWithGemini(params: {
  stores: string[];
  activeShoppingNames: string[];
  urgentWishlistNames: string[];
}): Promise<{ deals: PromoDealCardItem[]; sources: GroundedDealSource[] }> {
  const client = createGeminiClient();

  if (params.stores.length === 0) {
    throw new Error('Wybierz co najmniej jeden ulubiony sklep powyżej.');
  }

  const shoppingPart =
    params.activeShoppingNames.length > 0
      ? params.activeShoppingNames.slice(0, 15).join(', ')
      : 'brak pozycji';
  const wishlistPart =
    params.urgentWishlistNames.length > 0
      ? params.urgentWishlistNames.slice(0, 6).join(', ')
      : 'brak pilnych';
  const staplesPart = HOUSEHOLD_STAPLE_PROMO_TARGETS.join(', ');

  const prompt = `Przeszukaj aktualne polskie promocje, gazetki promocyjne (np. Blix, Ding, Pepper.pl, strony sklepów) dla wybranych sklepów: [${params.stores.join(', ')}].
Skup się na naszych bieżących potrzebach:
1) Nasza lista zakupów: [${shoppingPart}]
2) Pilne do mieszkania: [${wishlistPart}]
3) Stałe zakupy pary z kotem: [${staplesPart}]

Zwróć od 4 do 8 najciekawszych ofert WYŁĄCZNIE jako jeden obiekt JSON (bez markdown):
{
  "deals": [
    {
      "productName": "Konkretna nazwa produktu z promocji",
      "storeName": "Sklep (np. Biedronka, Lidl)",
      "promoPricePln": 14.99,
      "discountLabel": "np. -28% z Lidl Plus / 2+1 gratis / 14,99 zł/kg",
      "validityLabel": "np. Aktualna gazetka / do soboty",
      "quantityValue": 1,
      "unit": "szt"
    }
  ]
}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sources = extractVerifiedGroundedUrls(interaction);
    const rawText = interaction.output_text?.trim() ?? '';
    const parsed = parseJsonObjectFromText(rawText);

    const rawDeals =
      parsed && Array.isArray(parsed.deals) ? parsed.deals : [];

    const deals: PromoDealCardItem[] = [];
    rawDeals.slice(0, 10).forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const productName =
        typeof obj.productName === 'string'
          ? obj.productName.trim().slice(0, 90)
          : '';
      if (!productName) return;

      const storeName =
        typeof obj.storeName === 'string' && obj.storeName.trim()
          ? obj.storeName.trim().slice(0, 40)
          : params.stores[0];

      const priceNum = Number(obj.promoPricePln);
      const promoPricePln =
        obj.promoPricePln !== null && Number.isFinite(priceNum) && priceNum > 0
          ? Math.round(priceNum * 100) / 100
          : null;

      const discountLabel =
        typeof obj.discountLabel === 'string' && obj.discountLabel.trim()
          ? obj.discountLabel.trim().slice(0, 80)
          : promoPricePln !== null
            ? `${promoPricePln.toFixed(2).replace('.', ',')} zł`
            : 'Oferta promocyjna';

      const validityLabel =
        typeof obj.validityLabel === 'string' && obj.validityLabel.trim()
          ? obj.validityLabel.trim().slice(0, 60)
          : 'Aktualna oferta';

      const qtyNum = Number(obj.quantityValue);
      const quantityValue =
        Number.isFinite(qtyNum) && qtyNum > 0
          ? Math.round(qtyNum * 100) / 100
          : 1;
      const unit = normalizeUnit(obj.unit);
      const category = normalizeCategory(obj.category, productName);
      const isFood = isFoodShoppingCategory(category);

      const storeFirstWord = storeName.toLowerCase().split(/\s+/)[0];
      const matchedSource =
        sources.find(
          (s) =>
            s.url.toLowerCase().includes(storeFirstWord) ||
            s.title.toLowerCase().includes(storeFirstWord)
        ) ??
        sources[idx] ??
        null;

      deals.push({
        id: `deal_${Date.now()}_${idx}`,
        productName,
        storeName,
        promoPricePln,
        discountLabel,
        validityLabel,
        category,
        isFood,
        quantityValue,
        unit,
        sourceUrl: matchedSource?.url ?? null,
      });
    });

    return { deals, sources };
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wyszukać aktualnych promocji przez AI.'
    );
  }
}

const CART_ESTIMATE_SCHEMA = {
  type: 'object',
  properties: {
    estimatedTotalPln: {
      type: 'number',
      description: 'Szacowany łączny koszt niekupionych produktów z listy w PLN.',
    },
    swaps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          originalItem: { type: 'string' },
          cheaperAlternative: { type: 'string' },
          estimatedSavingPln: { type: 'number' },
        },
        required: ['originalItem', 'cheaperAlternative', 'estimatedSavingPln'],
      },
    },
    loyaltyAppNote: {
      type: 'string',
      description:
        'Krótka wskazówka o kuponach Moja Biedronka / Lidl Plus dla tej listy.',
    },
  },
  required: ['estimatedTotalPln', 'swaps', 'loyaltyAppNote'],
};

export async function estimateCartCostWithGemini(
  uncheckedItems: ShoppingItem[]
): Promise<{
  estimatedTotalPln: number;
  swaps: CheaperSwapSuggestion[];
  loyaltyAppNote: string;
}> {
  const client = createGeminiClient();
  if (uncheckedItems.length === 0) {
    throw new Error('Lista niekupionych produktów jest pusta.');
  }

  const itemsDesc = uncheckedItems
    .slice(0, 35)
    .map(
      (i) =>
        `${i.name} (${i.quantity}${i.promoPrice ? `, promo ${i.promoPrice} zł` : ''})`
    )
    .join(', ');

  const prompt = `Oszacuj realistyczny łączny koszt zakupu poniższej listy w polskich dyskontach (Biedronka / Lidl / Rossmann) w 2026 roku:
[${itemsDesc}]
Zaproponuj 2 lub 3 konkretne, praktyczne tańsze zamienniki (np. dobre marki własne, wielopaki) oraz krótką wskazówkę dot. aplikacji Moja Biedronka / Lidl Plus.`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CART_ESTIMATE_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Brak odpowiedzi z wyceną AI.');
    }

    const parsed = JSON.parse(rawText) as {
      estimatedTotalPln?: unknown;
      swaps?: unknown[];
      loyaltyAppNote?: unknown;
    };

    const totalNum = Number(parsed.estimatedTotalPln);
    const estimatedTotalPln =
      Number.isFinite(totalNum) && totalNum >= 0
        ? Math.round(totalNum * 100) / 100
        : 0;

    const swaps: CheaperSwapSuggestion[] = Array.isArray(parsed.swaps)
      ? parsed.swaps
          .slice(0, 3)
          .filter((s): s is Record<string, unknown> =>
            Boolean(s && typeof s === 'object')
          )
          .map((s) => ({
            originalItem:
              typeof s.originalItem === 'string'
                ? s.originalItem.trim().slice(0, 60)
                : 'Produkt',
            cheaperAlternative:
              typeof s.cheaperAlternative === 'string'
                ? s.cheaperAlternative.trim().slice(0, 120)
                : 'Marka własna dyskontu',
            estimatedSavingPln: Math.max(
              0,
              Math.round((Number(s.estimatedSavingPln) || 3) * 100) / 100
            ),
          }))
      : [];

    const loyaltyAppNote =
      typeof parsed.loyaltyAppNote === 'string' && parsed.loyaltyAppNote.trim()
        ? parsed.loyaltyAppNote.trim().slice(0, 260)
        : 'Sprawdź aktywne kupony w Moja Biedronka i Lidl Plus przed podejściem do kasy.';

    return { estimatedTotalPln, swaps, loyaltyAppNote };
  } catch (err) {
    throw mapGeminiError(err, 'Nie udało się przeliczyć koszyka przez AI.');
  }
}

// ---------------------------------------------------------------------------
// AI Fridge Chef ("Zrób szybki posiłek AI")
// ---------------------------------------------------------------------------

export interface FridgeMealIdea {
  id: string;
  title: string;
  prepMinutes: number;
  calories: number;
  proteinGrams: number;
  usedPantryItems: string[];
  missingIngredients: string[];
  steps: string[];
}

const FRIDGE_MEALS_SCHEMA = {
  type: 'object',
  properties: {
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          prepMinutes: { type: 'number' },
          calories: { type: 'number' },
          proteinGrams: { type: 'number' },
          usedPantryItems: {
            type: 'array',
            items: { type: 'string' },
          },
          missingIngredients: {
            type: 'array',
            items: { type: 'string' },
          },
          steps: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'title',
          'prepMinutes',
          'calories',
          'proteinGrams',
          'usedPantryItems',
          'missingIngredients',
          'steps',
        ],
      },
    },
  },
  required: ['meals'],
} as const;

/**
 * Generates 3 practical Polish meal ideas from current `pantry_items`,
 * explicitly prioritizing items close to expiry.
 */
export async function generateFridgeMealsWithGemini(params: {
  pantryItems: PantryItem[];
  filters: FridgeChefFilter[];
}): Promise<FridgeMealIdea[]> {
  const client = createGeminiClient();

  const availableFood = params.pantryItems.filter(
    (item) => item.stockLevel !== 'brak' && item.zone !== 'inne'
  );
  if (availableFood.length === 0) {
    throw new Error(
      'Brak dostępnych produktów spożywczych w spiżarni — dodaj kilka składników albo zmień status z „Brak”.'
    );
  }

  const pantryLines = availableFood.slice(0, 45).map((item) => {
    const expiryWarn = getPantryExpiryWarning(item.expiryDate);
    const priorityTag = expiryWarn
      ? ` [PRIORYTET — ${expiryWarn.label.toUpperCase()}]`
      : item.expiryDate
        ? ` (termin: ${item.expiryDate})`
        : '';
    return `- ${item.name} (${item.quantity} ${item.unit}, strefa: ${PANTRY_ZONE_LABELS[item.zone]})${priorityTag}`;
  });

  const filtersText =
    params.filters.length > 0
      ? `Wybrane preferencje / filtry: ${params.filters.join(', ')}.`
      : 'Preferencje: szybkie, praktyczne i tanie dania na co dzień dla pary studenckiej.';

  const prompt = `Jesteś praktycznym polskim szefem kuchni dla pary studentów (często trenujących na siłowni, mieszkających razem w mieszkaniu 68 m²).

Dostępne produkty w naszej lodówce i spiżarni:
${pantryLines.join('\n')}

${filtersText}

Zasady:
1. Zaproponuj DOKŁADNIE 3 konkretne, apetyczne, realne pomysły na posiłki po polsku.
2. NAJWYŻSZY PRIORYTET: maksymalnie wykorzystaj produkty oznaczone jako [PRIORYTET], których termin ważności zaraz mija, żeby nic się nie zmarnowało!
3. Dla każdego dania podaj:
   - tytuł po polsku,
   - realny czas przygotowania w minutach (prepMinutes),
   - szacowaną kaloryczność na 1 solidną porcję (calories) i białko w gramach (proteinGrams),
   - listę składników wykorzystanych z naszej spiżarni (usedPantryItems),
   - listę ewentualnych brakujących drobnych składników do dokupienia (missingIngredients — pusta tablica [], jeśli wszystko mamy poza solą/pieprzem/wodą),
   - 3 do 5 krótkich, prostych kroków wykonania po polsku (steps).`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FRIDGE_MEALS_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini nie zwróciło propozycji posiłków. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as { meals?: unknown[] };
    if (!Array.isArray(parsed.meals) || parsed.meals.length === 0) {
      throw new Error('Nie udało się odczytać propozycji posiłków AI.');
    }

    return parsed.meals.slice(0, 3).map((raw, idx) => {
      const m =
        raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      return {
        id: `meal_${Date.now()}_${idx}`,
        title:
          typeof m.title === 'string' && m.title.trim()
            ? m.title.trim().slice(0, 120)
            : `Szybki posiłek #${idx + 1}`,
        prepMinutes: Math.max(
          5,
          Math.min(180, Math.round(Number(m.prepMinutes) || 15))
        ),
        calories: Math.max(
          100,
          Math.min(2000, Math.round(Number(m.calories) || 500))
        ),
        proteinGrams: Math.max(
          5,
          Math.min(180, Math.round(Number(m.proteinGrams) || 35))
        ),
        usedPantryItems: Array.isArray(m.usedPantryItems)
          ? m.usedPantryItems
              .filter(
                (x): x is string => typeof x === 'string' && x.trim().length > 0
              )
              .map((x) => x.trim().slice(0, 60))
              .slice(0, 10)
          : [],
        missingIngredients: Array.isArray(m.missingIngredients)
          ? m.missingIngredients
              .filter(
                (x): x is string => typeof x === 'string' && x.trim().length > 0
              )
              .map((x) => x.trim().slice(0, 60))
              .slice(0, 8)
          : [],
        steps: Array.isArray(m.steps)
          ? m.steps
              .filter(
                (x): x is string => typeof x === 'string' && x.trim().length > 0
              )
              .map((x) => x.trim().slice(0, 220))
              .slice(0, 6)
          : [
              'Przygotuj składniki i podsmaż do uzyskania ulubionej konsystencji.',
            ],
      };
    });
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować propozycji posiłków AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// AI Photo Interior Helper ("AI Pomysł na kąt")
// ---------------------------------------------------------------------------

const INTERIOR_IDEAS_SCHEMA = {
  type: 'object',
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          conceptSummary: { type: 'string' },
          totalEstimatedPln: { type: 'number' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                storeHint: { type: 'string' },
                estimatedPricePln: { type: 'number' },
                dimensionsNote: { type: 'string' },
              },
              required: [
                'name',
                'storeHint',
                'estimatedPricePln',
                'dimensionsNote',
              ],
            },
          },
        },
        required: ['title', 'conceptSummary', 'totalEstimatedPln', 'items'],
      },
    },
  },
  required: ['ideas'],
} as const;

/**
 * Analyzes a photo of an empty corner/wall/room with Gemini Vision and returns
 * 3 practical student-budget Polish interior arrangement ideas with real affordable store products.
 */
export async function generateInteriorIdeasWithGemini(params: {
  imageBase64: string;
  mimeType: 'image/jpeg';
  room: ApartmentRoom;
  dimensions?: string;
  maxBudgetPln?: number | null;
}): Promise<InteriorArrangementIdea[]> {
  const client = createGeminiClient();

  const dimsText = params.dimensions?.trim()
    ? `Orientacyjne wymiary miejsca: ${params.dimensions.trim()}.`
    : 'Wymiary: oszacuj proporcjonalnie na podstawie zdjęcia (mieszkanie 68 m²).';

  const budgetText =
    typeof params.maxBudgetPln === 'number' && params.maxBudgetPln > 0
      ? `Maksymalny docelowy budżet na całą aranżację: ok. ${Math.round(params.maxBudgetPln)} zł.`
      : 'Budżet: studencki, rozsądny cenowo (szukamy świetnego efektu za nieduże pieniądze).';

  const prompt = `Jesteś praktycznym polskim projektantem wnętrz pomagającym młodej parze studentów urządzić wynajmowane mieszkanie 68 m² (bez kosztownych remontów, rozwiązania łatwe do złożenia i przyjazne kaucji).

Pomieszczenie: ${params.room}.
${dimsText}
${budgetText}

Na podstawie załączonego zdjęcia zaproponuj DOKŁADNIE 3 różne, praktyczne i estetyczne pomysły aranżacji tego miejsca po polsku (np. 1. Funkcjonalny / do przechowywania, 2. Przytulny / klimatyczny, 3. Budżetowy / szybki efekt).
Dla każdego pomysłu:
- podaj chwytliwy tytuł po polsku (title),
- krótkie wyjaśnienie w 1-2 zdaniach, jak ustawić meble/dodatki w kadrze ze zdjęcia (conceptSummary),
- łączny szacowany koszt w zł (totalEstimatedPln),
- 3 do 4 konkretne, realne produkty z przystępnych polskich sklepów (IKEA, Jysk, Allegro, Pepco, Action), z realistyczną ceną w zł (estimatedPricePln) i krótką notatką o wymiarach lub kolorze (dimensionsNote).`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: [
        { type: 'text', text: prompt },
        {
          type: 'image',
          data: params.imageBase64,
          mime_type: params.mimeType,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: INTERIOR_IDEAS_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini nie zwróciło pomysłów aranżacji. Spróbuj zrobić wyraźniejsze zdjęcie.'
      );
    }

    const parsed = JSON.parse(rawText) as { ideas?: unknown[] };
    if (!Array.isArray(parsed.ideas) || parsed.ideas.length === 0) {
      throw new Error('Nie udało się odczytać propozycji aranżacji wnętrza.');
    }

    return parsed.ideas.slice(0, 3).map((raw, idx) => {
      const idea =
        raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const rawItems = Array.isArray(idea.items) ? idea.items : [];
      const items: InteriorSuggestedProduct[] = rawItems
        .slice(0, 5)
        .filter((it): it is Record<string, unknown> =>
          Boolean(it && typeof it === 'object')
        )
        .map((it, itemIdx) => ({
          id: `int_item_${Date.now()}_${idx}_${itemIdx}`,
          name:
            typeof it.name === 'string' && it.name.trim()
              ? it.name.trim().slice(0, 100)
              : 'Dodatek do wnętrza',
          storeHint:
            typeof it.storeHint === 'string' && it.storeHint.trim()
              ? it.storeHint.trim().slice(0, 40)
              : 'IKEA',
          estimatedPricePln: Math.max(
            0,
            Math.round(Number(it.estimatedPricePln) || 79)
          ),
          dimensionsNote:
            typeof it.dimensionsNote === 'string'
              ? it.dimensionsNote.trim().slice(0, 140)
              : '',
        }));

      const computedSum = items.reduce((s, it) => s + it.estimatedPricePln, 0);
      const totalNum = Number(idea.totalEstimatedPln);

      return {
        id: `idea_${Date.now()}_${idx}`,
        title:
          typeof idea.title === 'string' && idea.title.trim()
            ? idea.title.trim().slice(0, 100)
            : `Pomysł aranżacji #${idx + 1}`,
        conceptSummary:
          typeof idea.conceptSummary === 'string' && idea.conceptSummary.trim()
            ? idea.conceptSummary.trim().slice(0, 300)
            : 'Funkcjonalne zagospodarowanie przestrzeni w studenckim budżecie.',
        totalEstimatedPln:
          Number.isFinite(totalNum) && totalNum > 0
            ? Math.round(totalNum)
            : computedSum,
        items,
      };
    });
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować pomysłów aranżacji AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// Voice & Text Multi-Action Assistant + Smart Household Q&A
// ---------------------------------------------------------------------------

const ASSISTANT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['actions', 'qa'] },
    summary: { type: 'string' },
    shopping_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          quantity: { type: 'string' },
          category: { type: 'string' },
          isFood: { type: 'boolean' },
        },
        required: ['name', 'category', 'isFood'],
      },
    },
    expense_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          amount: { type: 'number' },
          category: { type: 'string' },
        },
        required: ['title', 'amount', 'category'],
      },
    },
    schedule_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: { type: 'string' },
          date: { type: 'string' },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          isShared: { type: 'boolean' },
        },
        required: ['title', 'category', 'date', 'startTime'],
      },
    },
    pet_update: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: {
            type: 'string',
            enum: ['fedMorning', 'fedEvening', 'freshWater', 'litterCleaned'],
          },
          done: { type: 'boolean' },
        },
        required: ['field', 'done'],
      },
    },
    chore_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          room: { type: 'string' },
          frequencyDays: { type: 'number' },
          effortPoints: { type: 'number' },
        },
        required: ['title'],
      },
    },
    exam_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          subject: { type: 'string' },
          examType: { type: 'string' },
          date: { type: 'string' },
          stressLevel: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['subject', 'examType', 'date'],
      },
    },
    wishlist_add: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          room: { type: 'string' },
          estimatedPrice: { type: 'number' },
          priority: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  required: ['mode', 'summary'],
} as const;

function normalizeChoreRoom(raw: unknown): ChoreRoom {
  if (
    raw === 'Kuchnia' ||
    raw === 'Łazienka' ||
    raw === 'Salon' ||
    raw === 'Sypialnia' ||
    raw === 'Inne'
  ) {
    return raw;
  }
  return 'Inne';
}

function normalizeEffort(raw: unknown): ChoreEffortPoints {
  const n = Number(raw);
  if (n >= 25) return 30;
  if (n >= 15) return 20;
  if (n <= 7) return 5;
  return 10;
}

function normalizeRoom(raw: unknown): ApartmentRoom {
  const valid: ApartmentRoom[] = [
    'Kuchnia',
    'Salon',
    'Łazienka',
    'Sypialnia',
    'Biurko / Elektronika',
    'AGD i Sprzątanie',
    'Przedpokój',
    'Balkon',
  ];
  if (typeof raw === 'string' && (valid as string[]).includes(raw)) {
    return raw as ApartmentRoom;
  }
  return 'Salon';
}

function normalizeWishPriority(raw: unknown): WishlistPriority {
  if (raw === 'Pilne' || raw === 'Na później') return raw;
  return 'Średnie';
}

function addOneHourHHMM(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '19:00';
  const nextH = Math.min(23, h + 1);
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Parses a natural Polish voice/text input into multiple structured SyncLife actions,
 * OR answers a Smart Household Q&A question using the live household snapshot.
 * Strictly requires a user-supplied BYOK key in `localStorage`.
 */
export async function runSyncLifeAssistantWithGemini(
  userText: string,
  snapshot: HouseholdAiSnapshot
): Promise<AssistantTurnResult> {
  const client = createGeminiClient();

  const prompt = `Jesteś inteligentnym polskim asystentem pary studentów mieszkających razem w aplikacji SyncLife.
Dzisiejsza data: ${snapshot.todayKey} (${snapshot.todayPolishLabel}). Jutro: ${snapshot.tomorrowKey}.

AKTUALNY STAN MIESZKANIA (JSON):
${JSON.stringify(snapshot)}

ZADANIE:
Przeanalizuj wypowiedź użytkownika po polsku:
"${userText.replace(/"/g, '\\"')}"

1. Jeśli użytkownik ZADAJE PYTANIE (np. "Kiedy mamy razem wolne?", "Ile zostało budżetu?", "Czy kot jadł dzisiaj?", "Co mamy w lodówce?"), ustaw mode = "qa", nie dodawaj żadnych akcji, a w polu "summary" podaj konkretną, naturalną, zwięzłą odpowiedź po polsku (max 3 zdania) na podstawie JSON-a powyżej.
2. Jeśli użytkownik WYDAJE POLECENIA (może być wiele akcji naraz w jednym zdaniu!), ustaw mode = "actions", w "summary" napisz krótkie 1-zdaniowe potwierdzenie po polsku i wypełnij odpowiednie tablice:
   - shopping_add: produkty na listę zakupów (category z: "Warzywa i owoce", "Nabiał i jajka", "Mięso i ryby", "Pieczywo i suche", "Dla kota", "Chemia i dom", "Inne"; isFood=true TYLKO dla jedzenia ludzi, false dla kota i chemii).
   - expense_add: wydatki w PLN (title, amount, category z: "Zakupy", "Jedzenie na mieście", "Chemia", "Dla Kota", "Rozrywka", "Rachunki").
   - schedule_add: wpisy do kalendarza (title, category: "uni" | "work" | "gym" | "shared" | "family", date w formacie YYYY-MM-DD, startTime HH:MM, opcjonalnie endTime HH:MM, isShared).
   - pet_update: status opieki nad kotem (field: "fedMorning" | "fedEvening" | "freshWater" | "litterCleaned", done: true/false).
   - chore_add: nowe zadanie sprzątania (title, room, frequencyDays, effortPoints).
   - exam_add: nowe zaliczenie/kolokwium/egzamin (subject, examType, date YYYY-MM-DD, stressLevel: "Luz" | "Średnie" | "Ciężkie / Sesja", notes).
   - wishlist_add: rzecz do mieszkania (name, room, estimatedPrice w PLN, priority: "Pilne" | "Średnie" | "Na później").`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ASSISTANT_RESPONSE_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Asystent AI nie zwrócił odpowiedzi. Spróbuj sformułować polecenie jeszcze raz.'
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const actions: AssistantParsedAction[] = [];
    let idx = 0;

    if (Array.isArray(parsed.shopping_add)) {
      for (const raw of parsed.shopping_add) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!name) continue;
        const category = normalizeCategory(item.category, name);
        const isFood =
          typeof item.isFood === 'boolean'
            ? item.isFood &&
              category !== 'Dla kota' &&
              category !== 'Chemia i dom'
            : detectIsFoodItem({ category });
        actions.push({
          id: `shop_${Date.now()}_${idx++}`,
          type: 'shopping_add',
          selected: true,
          name: name.slice(0, 120),
          quantity:
            typeof item.quantity === 'string' && item.quantity.trim()
              ? item.quantity.trim().slice(0, 40)
              : '1 szt.',
          category,
          isFood,
        });
      }
    }

    if (Array.isArray(parsed.expense_add)) {
      for (const raw of parsed.expense_add) {
        if (!raw || typeof raw !== 'object') continue;
        const exp = raw as Record<string, unknown>;
        const amount = Number(exp.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const title =
          typeof exp.title === 'string' && exp.title.trim()
            ? exp.title.trim().slice(0, 120)
            : 'Wydatek';
        actions.push({
          id: `exp_${Date.now()}_${idx++}`,
          type: 'expense_add',
          selected: true,
          title,
          amount: Math.round(amount * 100) / 100,
          category: normalizeAssistantExpenseCategory(exp.category),
        });
      }
    }

    if (Array.isArray(parsed.schedule_add)) {
      for (const raw of parsed.schedule_add) {
        if (!raw || typeof raw !== 'object') continue;
        const sc = raw as Record<string, unknown>;
        const title = typeof sc.title === 'string' ? sc.title.trim() : '';
        if (!title) continue;
        const startTime =
          typeof sc.startTime === 'string' && /^\d{2}:\d{2}$/.test(sc.startTime)
            ? sc.startTime
            : '18:00';
        const endTime =
          typeof sc.endTime === 'string' && /^\d{2}:\d{2}$/.test(sc.endTime)
            ? sc.endTime
            : addOneHourHHMM(startTime);
        const date =
          typeof sc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sc.date)
            ? sc.date
            : snapshot.todayKey;
        const category = normalizeAssistantScheduleCategory(sc.category);
        actions.push({
          id: `sched_${Date.now()}_${idx++}`,
          type: 'schedule_add',
          selected: true,
          title: title.slice(0, 120),
          category,
          date,
          startTime,
          endTime,
          isShared:
            typeof sc.isShared === 'boolean'
              ? sc.isShared
              : category === 'Wspólne',
        });
      }
    }

    if (Array.isArray(parsed.pet_update)) {
      for (const raw of parsed.pet_update) {
        if (!raw || typeof raw !== 'object') continue;
        const pu = raw as Record<string, unknown>;
        const field = mapPetFieldToTaskKey(pu.field);
        if (!field) continue;
        actions.push({
          id: `pet_${Date.now()}_${idx++}`,
          type: 'pet_update',
          selected: true,
          field,
          taskKey: PET_FIELD_TO_TASK_KEY[field],
          done: pu.done !== false,
        });
      }
    }

    if (Array.isArray(parsed.chore_add)) {
      for (const raw of parsed.chore_add) {
        if (!raw || typeof raw !== 'object') continue;
        const ch = raw as Record<string, unknown>;
        const title = typeof ch.title === 'string' ? ch.title.trim() : '';
        if (!title) continue;
        actions.push({
          id: `chore_${Date.now()}_${idx++}`,
          type: 'chore_add',
          selected: true,
          title: title.slice(0, 120),
          room: normalizeChoreRoom(ch.room),
          frequencyDays: Math.max(
            1,
            Math.min(30, Math.round(Number(ch.frequencyDays) || 7))
          ),
          effortPoints: normalizeEffort(ch.effortPoints),
        });
      }
    }

    if (Array.isArray(parsed.exam_add)) {
      for (const raw of parsed.exam_add) {
        if (!raw || typeof raw !== 'object') continue;
        const ex = raw as Record<string, unknown>;
        const subject = typeof ex.subject === 'string' ? ex.subject.trim() : '';
        if (!subject) continue;
        actions.push({
          id: `exam_${Date.now()}_${idx++}`,
          type: 'exam_add',
          selected: true,
          subject: subject.slice(0, 120),
          examType: normalizeExamType(ex.examType),
          date:
            typeof ex.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ex.date)
              ? ex.date
              : snapshot.tomorrowKey,
          stressLevel: normalizeExamStress(ex.stressLevel),
          notes:
            typeof ex.notes === 'string' ? ex.notes.trim().slice(0, 300) : '',
        });
      }
    }

    if (Array.isArray(parsed.wishlist_add)) {
      for (const raw of parsed.wishlist_add) {
        if (!raw || typeof raw !== 'object') continue;
        const w = raw as Record<string, unknown>;
        const name = typeof w.name === 'string' ? w.name.trim() : '';
        if (!name) continue;
        actions.push({
          id: `wish_${Date.now()}_${idx++}`,
          type: 'wishlist_add',
          selected: true,
          name: name.slice(0, 120),
          room: normalizeRoom(w.room),
          estimatedPrice: Math.max(
            0,
            Math.round(Number(w.estimatedPrice) || 100)
          ),
          priority: normalizeWishPriority(w.priority),
        });
      }
    }

    const mode =
      parsed.mode === 'actions' && actions.length > 0 ? 'actions' : 'qa';
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : mode === 'actions'
          ? `Przygotowano ${actions.length} akcji do zatwierdzenia.`
          : 'Gotowe!';

    return {
      mode,
      summary,
      actions,
      source: 'gemini',
    };
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się przeanalizować polecenia przez Asystenta AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// "AI: Ogarnij nam tydzień" Weekly Briefing Generator
// ---------------------------------------------------------------------------

const WEEKLY_BRIEFING_SCHEMA = {
  type: 'object',
  properties: {
    bestDayForShoppingAndChores: { type: 'string' },
    moneyAndWishlist: { type: 'string' },
    fridgeAndDinners: { type: 'string' },
    catAndDeadlines: { type: 'string' },
  },
  required: [
    'bestDayForShoppingAndChores',
    'moneyAndWishlist',
    'fridgeAndDinners',
    'catAndDeadlines',
  ],
} as const;

export async function generateWeeklyBriefingWithGemini(
  snapshot: HouseholdAiSnapshot,
  generatedByName: string
): Promise<WeeklyBriefingCache> {
  const client = createGeminiClient();

  const prompt = `Jesteś serdecznym, konkretnym polskim asystentem pary studentów mieszkających razem w 68 m² z kotem.
Na podstawie poniższego, aktualnego podsumowania ich gospodarstwa domowego przygotuj 4 zwięzłe, praktyczne karty na ten tydzień (po 1–2 krótkie, konkretne zdania na każdą kartę, 100% naturalny polski, bez lania wody):

1. bestDayForShoppingAndChores ("Najlepszy dzień na zakupy i ogarnianie") — wskaż konkretny dzień/okno wolne z grafiku na zakupy i zaległe sprzątanie.
2. moneyAndWishlist ("Kasa i zakupy do mieszkania") — oceń pozostały budżet tygodniowy (zł/dzień) i wskaż top pilny zakup z wishlisty.
3. fridgeAndDinners ("Lodówka i obiadki") — zasugeruj co zużyć z produktów z krótką datą ważności i prosty pomysł na szybki studencki obiad.
4. catAndDeadlines ("Kot i ważne terminy") — przypomnij o niskich zapasach kota (<20%), karmieniu/kuwecie oraz najbliższych zaliczeniach/egzaminach.

DANE GOSPODARSTWA (JSON):
${JSON.stringify(snapshot)}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: WEEKLY_BRIEFING_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło planu tygodnia. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const fallback = buildLocalWeeklyBriefingFallback(snapshot, generatedByName);

    const pick = (val: unknown, fb: string) =>
      typeof val === 'string' && val.trim() ? val.trim().slice(0, 580) : fb;

    return {
      updatedAtLabel: fallback.updatedAtLabel,
      generatedByName: generatedByName.trim().slice(0, 40) || 'Domownik',
      bestDayForShoppingAndChores: pick(
        parsed.bestDayForShoppingAndChores,
        fallback.bestDayForShoppingAndChores
      ),
      moneyAndWishlist: pick(parsed.moneyAndWishlist, fallback.moneyAndWishlist),
      fridgeAndDinners: pick(parsed.fridgeAndDinners, fallback.fridgeAndDinners),
      catAndDeadlines: pick(parsed.catAndDeadlines, fallback.catAndDeadlines),
    };
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować planu tygodnia przez Gemini AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// Polish Natural Language Command Bar (Cmd+K) — Structured JSON Parser
// ---------------------------------------------------------------------------

const COMMAND_PALETTE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['expense', 'shopping', 'task'] },
          title: { type: 'string' },
          amount: { type: 'number' },
          category: { type: 'string' },
          date: { type: 'string' },
          name: { type: 'string' },
          quantityValue: { type: 'number' },
          unit: { type: 'string' },
          priority: { type: 'string', enum: ['Pilne na dziś', 'Przy okazji'] },
          isFood: { type: 'boolean' },
          storeHint: { type: 'string' },
          dueDate: { type: 'string' },
          scope: { type: 'string', enum: ['shared', 'private'] },
        },
        required: ['type'],
      },
    },
  },
  required: ['summary', 'actions'],
} as const;

/**
 * Parses a natural Polish sentence from the global Cmd+K Command Bar into
 * defensively validated SyncLife actions (`expense`, `shopping`, `task`)
 * using `gemini-4-hydrogen` with strict JSON schema output.
 */
export async function parsePolishCommandWithGemini(
  userInput: string,
  todayKey: string = getTodayLocalDateKey()
): Promise<ParsedCommandResult> {
  const cleanInput = userInput.trim();
  if (!cleanInput) {
    return { summary: 'Wpisz polecenie po polsku.', actions: [] };
  }

  const client = createGeminiClient();
  const tomorrowKey = getTomorrowLocalDateKey(todayKey);

  const prompt = `Jesteś precyzyjnym parserem poleceń głosowych i tekstowych w polskiej aplikacji domowej SyncLife.
Dzisiejsza data: ${todayKey}. Jutro: ${tomorrowKey}.

ZADANIE:
Zamień poniższe zdanie użytkownika po polsku na tablicę konkretnych, ustrukturyzowanych akcji (JSON):
"${cleanInput.replace(/"/g, '\\"')}"

DOSTĘPNE TYPY AKCJI (pole "type"):
1. "expense" — wydatek w PLN (gdy użytkownik wspomina kwotę, zakup za pieniądze, paragon, opłatę):
   - title: zwięzła nazwa po polsku (np. "Mleko i chleb · Biedronka")
   - amount: liczba dodatnia w PLN (np. 24.5)
   - category: JEDNA z ["Zakupy", "Jedzenie na mieście", "Chemia", "Dla Kota", "Rozrywka", "Transport", "Dom", "Rachunki", "Inne"]
   - date: data w formacie YYYY-MM-DD (domyślnie "${todayKey}")

2. "shopping" — pozycja na listę zakupów (rozbij kilka produktów wymienionych po przecinku na OSOBNE akcje "shopping"!):
   - name: nazwa produktu po polsku z wielkiej litery (np. "Kawa ziarnista")
   - quantityValue: liczba dodatnia (domyślnie 1)
   - unit: JEDNA z ["szt", "kg", "g", "ml", "opak."]
   - category: JEDNA z ["Warzywa i owoce", "Nabiał i jajka", "Mięso i ryby", "Pieczywo i suche", "Dla kota", "Chemia i dom", "Inne"]
   - priority: "Pilne na dziś" lub "Przy okazji"
   - isFood: true TYLKO dla żywności dla ludzi; false dla "Dla kota" i "Chemia i dom"
   - storeHint: opcjonalnie nazwa sklepu jeśli podana (np. "Biedronka", "Lidl")

3. "task" — przypomnienie lub zadanie do zrobienia (gdy użytkownik pisze "przypomnij", "trzeba zrobić", "opłacić", "zadzwonić", itp.):
   - title: zwięzła treść zadania po polsku (np. "Opłacić rachunek za prąd")
   - dueDate: data w formacie YYYY-MM-DD jeśli wspomniano termin ("dziś" -> "${todayKey}", "jutro" -> "${tomorrowKey}", itp.), w przeciwnym razie pomiń
   - scope: "shared" (domyślnie) lub "private" (tylko gdy użytkownik wyraźnie pisze "prywatnie" / "tylko dla mnie")

W polu "summary" podaj bardzo krótkie, naturalne 1-zdaniowe podsumowanie po polsku.`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: COMMAND_PALETTE_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło odpowiedzi dla polecenia. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as unknown;
    return sanitizeParsedCommandResponse(parsed, todayKey);
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się przeanalizować polecenia przez Gemini AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// Compact "AI Daily Briefing" Generator (gemini-4-hydrogen + JSON schema)
// ---------------------------------------------------------------------------

const DAILY_BRIEFING_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    bullets: {
      type: 'array',
      items: { type: 'string' },
    },
    mood: { type: 'string', enum: ['great', 'steady', 'attention'] },
  },
  required: ['headline', 'bullets', 'mood'],
} as const;

/**
 * Generates a crisp, encouraging 2–3 bullet Polish daily briefing from live
 * Firestore household metrics using `gemini-4-hydrogen`.
 */
export async function generateDailyBriefingWithGemini(
  snapshot: DailyBriefingSnapshot,
  fingerprint: string
): Promise<DailyBriefingData> {
  const client = createGeminiClient();

  const prompt = `Jesteś zwięzłym, życzliwym polskim asystentem domowym w aplikacji SyncLife dla pary mieszkającej razem.
Przeanalizuj poniższy AKTUALNY stan gospodarstwa domowego (dane na żywo z Firestore) i przygotuj krótkie, konkretne podsumowanie dnia po polsku:

WYMAGANIA:
- headline: 1 krótkie, energetyczne zdanie podsumowujące dzień (max 95 znaków, BEZ emoji).
- bullets: DOKŁADNIE 3 krótkie, praktyczne punkty (każdy 1 zdanie, max 130 znaków, BEZ emoji, z konkretnymi liczbami z danych):
  1) Zadania / plan na dziś (otwarte zadania lub wydarzenia).
  2) Puls budżetu i tempo wydatków (kwota w zł, ile zostało na tydzień).
  3) Zakupy i cel oszczędnościowy (ile produktów na liście lub postęp celu).
- mood: "great" (wszystko idzie świetnie), "steady" (stabilnie), albo "attention" (przekroczony budżet lub pilne zaległości).

AKTUALNE DANE Z FIRESTORE (JSON):
${JSON.stringify(snapshot)}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DAILY_BRIEFING_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło dziennego podsumowania. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as unknown;
    return sanitizeDailyBriefingResponse(parsed, snapshot.dateKey, fingerprint);
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować podsumowania dnia przez Gemini AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// "AI Audyt Miesiąca" — Anonymized Category-Level Spending Audit
// ---------------------------------------------------------------------------

const MONTHLY_AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    tips: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string' },
          tip: { type: 'string' },
          estimatedSavingsPln: { type: 'number' },
        },
        required: ['category', 'tip', 'estimatedSavingsPln'],
      },
    },
  },
  required: ['headline', 'tips'],
} as const;

/**
 * Generates an executive Polish monthly spending audit from strictly anonymized
 * category totals and current vs. previous month comparisons (zero personal PII)
 * using `gemini-4-hydrogen`.
 */
export async function generateMonthlyAuditWithGemini(
  payload: AnonymizedMonthlyAuditPayload,
  fingerprint: string
): Promise<MonthlyAiAuditData> {
  const client = createGeminiClient();

  const prompt = `Jesteś rzeczowym, wspierającym polskim doradcą finansów domowych dla pary w aplikacji SyncLife.
Przeanalizuj poniższe zanonimizowane, zagregowane sumy kategorii wydatków za bieżący miesiąc i porównanie z poprzednim miesiącem:

WYMAGANIA (100% naturalny polski, BEZ emoji, konkretne liczby w zł):
- headline: 1 zwięzłe zdanie podsumowujące rytm wydatków w tym miesiącu (max 120 znaków).
- tips: DOKŁADNIE 3 konkretne, wykonalne porady dopasowane do najwyższych lub rosnących kategorii z danych:
  - category: nazwa kategorii z danych
  - tip: konkretna, praktyczna wskazówka po polsku (1 krótkie zdanie, max 160 znaków)
  - estimatedSavingsPln: realistyczna szacowana miesięczna oszczędność w PLN (liczba całkowita, np. 60, 120, 150)

ZANONIMIZOWANE DANE KATEGORII (JSON):
${JSON.stringify(payload)}`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: MONTHLY_AUDIT_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło analizy wydatków. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as unknown;
    return sanitizeMonthlyAuditResponse(parsed, payload.monthKey, fingerprint);
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować miesięcznej analizy wydatków przez Gemini AI.'
    );
  }
}

// ---------------------------------------------------------------------------
// "AI Planer Posiłków" — Structured Meal & Shopping Plan (gemini-4-hydrogen)
// ---------------------------------------------------------------------------

const MEAL_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayLabel: {
            type: 'string',
            description: 'Krótka etykieta dnia, np. "Dzień 1", "Dzień 2".',
          },
          title: {
            type: 'string',
            description: 'Naturalna, apetyczna polska nazwa dania dla dwóch osób.',
          },
          prepMinutes: {
            type: 'number',
            description: 'Szacowany czas przygotowania w minutach (liczba całkowita).',
          },
          estimatedCostPln: {
            type: 'number',
            description: 'Szacowany koszt składników na 2 porcje w PLN (liczba całkowita).',
          },
          shortDescription: {
            type: 'string',
            description: 'Jedno krótkie, konkretne zdanie opisujące danie po polsku (bez emoji).',
          },
        },
        required: [
          'dayLabel',
          'title',
          'prepMinutes',
          'estimatedCostPln',
          'shortDescription',
        ],
      },
    },
    totalEstimatedCostPln: {
      type: 'number',
      description: 'Łączny szacowany koszt wszystkich posiłków w PLN.',
    },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Czytelna polska nazwa produktu do kupienia w sklepie.',
          },
          quantity: {
            type: 'string',
            description: 'Skonsolidowana ilość dla 2 osób na cały plan, np. "500 g", "2 szt", "1 opak.".',
          },
          category: {
            type: 'string',
            enum: [
              'Warzywa i owoce',
              'Nabiał i jajka',
              'Mięso i ryby',
              'Pieczywo i suche',
              'Dla kota',
              'Chemia i dom',
              'Inne',
            ],
          },
        },
        required: ['name', 'quantity', 'category'],
      },
    },
  },
  required: ['meals', 'totalEstimatedCostPln', 'ingredients'],
} as const;

/**
 * Generates a structured Polish meal plan for two people plus a deduplicated,
 * consolidated shopping ingredient list using `gemini-4-hydrogen` (strict BYOK).
 */
export async function generateMealPlan(
  request: GenerateMealPlanRequest
): Promise<MealPlanData> {
  const client = createGeminiClient();

  const existingUncheckedNames = (request.existingShoppingItems ?? [])
    .filter((i) => !i.checked)
    .map((i) => i.name.trim())
    .filter(Boolean)
    .slice(0, 35);

  const safeNote = (request.note ?? '').trim();

  const prompt = `Jesteś doświadczonym polskim szefem kuchni i planerem zakupów domowych w aplikacji SyncLife dla pary (2 osoby).
Zaplanuj dokładnie ${request.days} smaczne, realistyczne obiady / główne posiłki na ${request.days} kolejne dni w stylu: „${request.style}”.
${safeNote ? `Dodatkowa wskazówka od pary (wykorzystaj posiadane składniki lub uwzględnij preferencję): „${safeNote}”.` : ''}
${existingUncheckedNames.length > 0 ? `Produkty aktualnie obecne na ich liście zakupów (dla kontekstu): ${existingUncheckedNames.join(', ')}.` : ''}

WYMAGANIA (100% naturalny polski, realia polskich sklepów typu Biedronka/Lidl, BEZ emoji):
1. meals: DOKŁADNIE ${request.days} pozycji (Dzień 1 .. Dzień ${request.days}) dla 2 osób:
   - dayLabel: np. "Dzień 1"
   - title: konkretna polska nazwa dania
   - prepMinutes: realistyczny czas w minutach (jeśli styl to "Szybkie (do 25 min)", maksymalnie 25 minut!)
   - estimatedCostPln: realistyczny koszt w PLN dla 2 osób
   - shortDescription: 1 krótkie, zachęcające zdanie (max 140 znaków)
2. totalEstimatedCostPln: suma szacowanych kosztów wszystkich posiłków w PLN.
3. ingredients: JEDNA zdeduplikowana, skonsolidowana lista składników do kupienia w sklepie dla wszystkich ${request.days} posiłków łącznie (nie powtarzaj tego samego produktu, zsumuj gramatury/sztuki; pomiń sól, pieprz i wodę; jeśli użytkownik napisał w dopisku, że dany produkt już ma w domu, nie dodawaj go do listy zakupów).
   - Każda pozycja ma: name, quantity (np. "400 g", "2 szt", "1 opak."), category (dokładnie jedna z dozwolonych kategorii sklepu).`;

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: MEAL_PLAN_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error(
        'Gemini AI nie zwróciło planu posiłków. Spróbuj ponownie.'
      );
    }

    const parsed = JSON.parse(rawText) as unknown;
    return sanitizeMealPlanResponse(parsed, {
      days: request.days,
      style: request.style,
      note: safeNote,
    });
  } catch (err) {
    throw mapGeminiError(
      err,
      'Nie udało się wygenerować planu posiłków przez Gemini AI.'
    );
  }
}



