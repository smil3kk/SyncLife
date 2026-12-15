import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  PackagePlus,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Expense,
  ShoppingCategory,
  ShoppingUnit,
} from '../../types/synclife';
import {
  analyzeImageWithGemini,
  compressImageForVision,
  isMissingApiKeyError,
  type AiScannerMode,
  type CompressedImagePayload,
  type ScannedProductItem,
  type ScannedReceiptResult,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';
import {
  lookupOpenFoodFactsBarcode,
  sanitizeBarcode,
  type BarcodeLookupResult,
} from '../../utils/openFoodFacts';
import { isFoodShoppingCategory } from '../../utils/pulseForgeMapper';
import {
  autoCategorizePolishProduct,
  formatShoppingQuantity,
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
} from '../../utils/shoppingHelpers';
import type { DirectPantryInput } from '../../services/syncLifeFirestore';
import type { AddShoppingOptions } from '../../pages/ShoppingPage';
import { AiContentSkeleton } from '../common/ViewSkeleton';

export type ScannerTab = 'barcode' | 'ai';

interface CameraScannerModalProps {
  open: boolean;
  initialTab?: ScannerTab;
  onClose: () => void;
  onAddShoppingItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
  onUpsertPantryItems: (items: DirectPantryInput[]) => Promise<number>;
  onAddExpense: (
    title: string,
    amount: number,
    category: Expense['category'],
    date?: string
  ) => void | Promise<void>;
}

interface NativeBarcodeDetector {
  detect(
    source: HTMLVideoElement | HTMLImageElement | ImageBitmap
  ): Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

const AI_MODES: { id: AiScannerMode; label: string; hint: string }[] = [
  {
    id: 'product',
    label: 'Produkt / Puste opakowanie',
    hint: 'Zrób zdjęcie skończonego produktu, aby dopisać go do zakupów.',
  },
  {
    id: 'note_fridge',
    label: 'Kartka / Lodówka',
    hint: 'Zdjęcie ręcznej listy na kartce albo wnętrza lodówki.',
  },
  {
    id: 'receipt',
    label: 'Paragon ze sklepu',
    hint: 'AI odczyta sklep, sumę PLN do wydatków i jedzenie do spiżarni.',
  },
];

function mapCameraError(err: unknown): string {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Brak dostępu do aparatu — zezwól przeglądarce na użycie kamery albo wgraj zdjęcie z galerii / wpisz kod ręcznie.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Nie wykryto aparatu w tym urządzeniu. Możesz wgrać zdjęcie z galerii lub wpisać kod EAN ręcznie.';
  }
  if (name === 'NotReadableError') {
    return 'Aparat jest aktualnie używany przez inną aplikację. Zamknij ją lub wybierz zdjęcie z galerii.';
  }
  return 'Nie udało się uruchomić podglądu kamery. Skorzystaj ze zdjęcia z galerii lub wpisz kod ręcznie.';
}

export function CameraScannerModal({
  open,
  initialTab = 'barcode',
  onClose,
  onAddShoppingItem,
  onUpsertPantryItems,
  onAddExpense,
}: CameraScannerModalProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const rawDomId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const html5ReaderId = `synclife-barcode-reader-${rawDomId}`;

  const [tab, setTab] = useState<ScannerTab>(initialTab);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // ---------------- TAB 1: BARCODE STATE ----------------
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [usingFallbackScanner, setUsingFallbackScanner] = useState(false);

  const [manualEan, setManualEan] = useState('');
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
  const [barcodeResult, setBarcodeResult] = useState<BarcodeLookupResult | null>(
    null
  );
  const [barcodeName, setBarcodeName] = useState('');
  const [barcodeQty, setBarcodeQty] = useState('1');
  const [barcodeUnit, setBarcodeUnit] = useState<ShoppingUnit>('szt');
  const [barcodeCategory, setBarcodeCategory] =
    useState<ShoppingCategory>('Pieczywo i suche');
  const [savingBarcodeAction, setSavingBarcodeAction] = useState<
    'shopping' | 'pantry' | null
  >(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectTimerRef = useRef<number | null>(null);
  const html5QrRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
  } | null>(null);
  const barcodeGalleryRef = useRef<HTMLInputElement | null>(null);
  const scanLockRef = useRef(false);

  // ---------------- TAB 2: AI VISION STATE ----------------
  const [aiMode, setAiMode] = useState<AiScannerMode>('product');
  const [compressedImage, setCompressedImage] =
    useState<CompressedImagePayload | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [scannedItems, setScannedItems] = useState<ScannedProductItem[] | null>(
    null
  );
  const [scannedReceipt, setScannedReceipt] =
    useState<ScannedReceiptResult | null>(null);
  const [syncReceiptFoodToPantry, setSyncReceiptFoodToPantry] = useState(true);
  const [savingAiAction, setSavingAiAction] = useState(false);

  const aiCameraInputRef = useRef<HTMLInputElement | null>(null);
  const aiGalleryInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Cleanly stop all active camera streams & timers
  const stopCamera = useCallback(async () => {
    if (detectTimerRef.current !== null) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (html5QrRef.current) {
      const instance = html5QrRef.current;
      html5QrRef.current = null;
      try {
        await instance.stop();
      } catch {
        // Ignore if already stopped
      }
      try {
        instance.clear();
      } catch {
        // Ignore DOM cleanup errors
      }
    }
    setCameraActive(false);
  }, []);

  const handleBarcodeDetected = useCallback(
    async (rawCode: string) => {
      const clean = sanitizeBarcode(rawCode);
      if (clean.length < 6 || scanLockRef.current) return;
      scanLockRef.current = true;

      await stopCamera();
      setCameraError(null);
      setLookingUpBarcode(true);
      try {
        const lookup = await lookupOpenFoodFactsBarcode(clean);
        setBarcodeResult(lookup);
        setBarcodeName(lookup.name);
        setBarcodeQty(String(lookup.quantityValue));
        setBarcodeUnit(lookup.unit);
        setBarcodeCategory(lookup.category);
      } catch (err) {
        setCameraError(
          err instanceof Error ? err.message : 'Nie udało się wyszukać kodu EAN.'
        );
      } finally {
        setLookingUpBarcode(false);
        scanLockRef.current = false;
      }
    },
    [stopCamera]
  );

  const startLiveBarcodeCamera = useCallback(async () => {
    await stopCamera();
    setCameraError(null);
    setBarcodeResult(null);
    setCameraStarting(true);
    scanLockRef.current = false;

    const NativeDetector = (
      window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (
      typeof NativeDetector === 'function' &&
      navigator.mediaDevices?.getUserMedia
    ) {
      try {
        setUsingFallbackScanner(false);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new NativeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'],
        });

        setCameraActive(true);
        setCameraStarting(false);

        detectTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const first = codes.find((c) => c.rawValue && c.rawValue.length >= 6);
            if (first?.rawValue) {
              void handleBarcodeDetected(first.rawValue);
            }
          } catch {
            // Frame skipped cleanly
          }
        }, 240);
        return;
      } catch (err) {
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name: unknown }).name)
            : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStarting(false);
          setCameraError(mapCameraError(err));
          return;
        }
        // Otherwise fall through to html5-qrcode fallback
        await stopCamera();
      }
    }

    // Fallback: html5-qrcode
    try {
      setUsingFallbackScanner(true);
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        'html5-qrcode'
      );

      // Give React 1 tick to ensure container div exists in DOM
      await new Promise((r) => window.setTimeout(r, 40));
      const container = document.getElementById(html5ReaderId);
      if (!container) {
        setCameraStarting(false);
        return;
      }

      const scanner = new Html5Qrcode(html5ReaderId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        verbose: false,
      });

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 135 },
        },
        (decodedText) => {
          void handleBarcodeDetected(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      html5QrRef.current = scanner;
      setCameraActive(true);
    } catch (err) {
      setCameraError(mapCameraError(err));
    } finally {
      setCameraStarting(false);
    }
  }, [handleBarcodeDetected, html5ReaderId, stopCamera]);

  // Scan barcode from an uploaded gallery image
  const handleBarcodeImageFile = async (file: File) => {
    setCameraError(null);
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        'html5-qrcode'
      );
      const tempId = `${html5ReaderId}-file`;
      let tempEl = document.getElementById(tempId);
      if (!tempEl) {
        tempEl = document.createElement('div');
        tempEl.id = tempId;
        tempEl.style.display = 'none';
        document.body.appendChild(tempEl);
      }
      const fileScanner = new Html5Qrcode(tempId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        verbose: false,
      });
      try {
        const decoded = await fileScanner.scanFile(file, false);
        await handleBarcodeDetected(decoded);
      } finally {
        fileScanner.clear();
        tempEl.remove();
      }
    } catch {
      setCameraError(
        'Nie wykryto wyraźnego kodu EAN na wybranym zdjęciu. Spróbuj zbliżyć kod albo wpisz cyfry ręcznie poniżej.'
      );
    }
  };

  // Lifecycle management when opening / switching tabs / closing
  useEffect(() => {
    if (!open) {
      void stopCamera();
      return;
    }
    setTab(initialTab);
    setToastMessage(null);
    setAiError(null);
    setCameraError(null);
    setBarcodeResult(null);
  }, [open, initialTab, stopCamera]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'barcode' && !barcodeResult) {
      void startLiveBarcodeCamera();
    } else {
      void stopCamera();
    }
    return () => {
      void stopCamera();
    };
  }, [open, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Barcode preview actions
  const handleBarcodeSave = async (target: 'shopping' | 'pantry') => {
    const cleanName = barcodeName.trim();
    if (!cleanName) {
      setCameraError('Wpisz nazwę produktu przed zapisaniem.');
      return;
    }

    const parsedNum = Number(barcodeQty.replace(',', '.'));
    const safeNum = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : 1;

    setSavingBarcodeAction(target);
    setCameraError(null);
    try {
      if (target === 'shopping') {
        await onAddShoppingItem(
          cleanName,
          formatShoppingQuantity(safeNum, barcodeUnit),
          barcodeCategory,
          {
            quantityValue: safeNum,
            unit: barcodeUnit,
            isFood: isFoodShoppingCategory(barcodeCategory),
          }
        );
        showToast(`Dodano „${cleanName}” do listy zakupów!`);
      } else {
        await onUpsertPantryItems([
          {
            name: cleanName,
            quantityValue: safeNum,
            unit: barcodeUnit,
            category: barcodeCategory,
          },
        ]);
        showToast(`Dodano „${cleanName}” prosto do spiżarni (PulseForge)!`);
      }

      setBarcodeResult(null);
      setBarcodeName('');
      setManualEan('');
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Nie udało się zapisać produktu.'
      );
    } finally {
      setSavingBarcodeAction(null);
    }
  };

  // ---------------- TAB 2: AI VISION HANDLERS ----------------
  const runGeminiOnCompressed = async (
    payload: CompressedImagePayload,
    modeToUse: AiScannerMode
  ) => {
    setAnalyzingAi(true);
    setAiError(null);
    setScannedItems(null);
    setScannedReceipt(null);

    try {
      const outcome = await analyzeImageWithGemini(payload, modeToUse);
      if (outcome.kind === 'receipt') {
        setScannedReceipt(outcome.receipt);
        setSyncReceiptFoodToPantry(
          outcome.receipt.items.some((item) => item.isFood)
        );
      } else {
        setScannedItems(outcome.items);
      }
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setAiError(err.message);
        openApiKeyModal({
          reason:
            'Aby rozpoznać produkt, listę lub paragon ze zdjęcia przez Skaner AI, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setAiError(null);
            void runGeminiOnCompressed(payload, modeToUse);
          },
        });
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Nie udało się przeanalizować zdjęcia.'
        );
      }
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleAiFileChosen = async (file: File) => {
    setAiError(null);
    setScannedItems(null);
    setScannedReceipt(null);

    try {
      const compressed = await compressImageForVision(file);
      setCompressedImage(compressed);
      await runGeminiOnCompressed(compressed, aiMode);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Nie udało się wczytać zdjęcia.'
      );
    }
  };

  const handleSaveSelectedAiItems = async () => {
    if (!scannedItems) return;
    const selected = scannedItems.filter((i) => i.selected && i.name.trim());
    if (selected.length === 0) return;

    setSavingAiAction(true);
    setAiError(null);
    try {
      for (const item of selected) {
        await onAddShoppingItem(
          item.name.trim(),
          formatShoppingQuantity(item.quantity, item.unit),
          item.category,
          {
            quantityValue: item.quantity,
            unit: item.unit,
            isFood: item.isFood,
          }
        );
      }
      showToast(`Dodano ${selected.length} pozycji do listy zakupów!`);
      setScannedItems(null);
      setCompressedImage(null);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać produktów na liście zakupów.'
      );
    } finally {
      setSavingAiAction(false);
    }
  };

  const handleSaveScannedReceipt = async () => {
    if (!scannedReceipt) return;
    if (
      !Number.isFinite(scannedReceipt.totalAmountPln) ||
      scannedReceipt.totalAmountPln <= 0
    ) {
      setAiError('Podaj poprawną kwotę z paragonu większą od 0 zł.');
      return;
    }

    setSavingAiAction(true);
    setAiError(null);
    try {
      await onAddExpense(
        `Paragon · ${scannedReceipt.storeName.trim() || 'Zakupy'}`,
        scannedReceipt.totalAmountPln,
        'Zakupy',
        scannedReceipt.date
      );

      let syncedCount = 0;
      if (syncReceiptFoodToPantry) {
        const foodItems = scannedReceipt.items
          .filter((i) => i.isFood && i.name.trim())
          .map((i) => ({
            name: i.name.trim(),
            quantityValue: i.quantity,
            unit: i.unit,
            category: i.category,
          }));
        if (foodItems.length > 0) {
          syncedCount = await onUpsertPantryItems(foodItems);
        }
      }

      showToast(
        syncedCount > 0
          ? `Zapisano wydatek i przeniesiono ${syncedCount} prod. do spiżarni!`
          : 'Zapisano paragon jako wydatek w Finansach!'
      );
      setScannedReceipt(null);
      setCompressedImage(null);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Nie udało się zapisać paragonu.'
      );
    } finally {
      setSavingAiAction(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-scanner-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-modal relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <h2
                  id="camera-scanner-title"
                  className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Skaner
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Kody kreskowe EAN oraz inteligentny Skaner AI
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij skaner"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* 2-Tab Segmented Control */}
            <div className="shrink-0 px-5 pt-4">
              <div
                role="tablist"
                aria-label="Tryb skanera"
                className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
              >
                {(
                  [
                    { id: 'barcode', label: 'Kod kreskowy', icon: Barcode },
                    { id: 'ai', label: 'Skaner AI', icon: Sparkles },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setTab(id)}
                      className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                        active
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[var(--accent)]" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 safe-bottom">
              {toastMessage && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-medium text-emerald-200"
                >
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{toastMessage}</span>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 1: KOD KRESKOWY (BarcodeDetector + html5-qrcode)      */}
              {/* ========================================================= */}
              {tab === 'barcode' && (
                <div className="space-y-4">
                  {/* Live Camera Viewport (when waiting for barcode) */}
                  {!barcodeResult && (
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black aspect-[16/10]">
                        {!usingFallbackScanner && (
                          <video
                            ref={videoRef}
                            playsInline
                            muted
                            autoPlay
                            className="h-full w-full object-cover"
                          />
                        )}
                        <div
                          id={html5ReaderId}
                          className={
                            usingFallbackScanner ? 'h-full w-full' : 'hidden'
                          }
                        />

                        {/* Scanning aim frame */}
                        {cameraActive && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 flex items-center justify-center"
                          >
                            <div className="h-28 w-60 rounded-2xl border-2 border-[var(--accent)]/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
                          </div>
                        )}

                        {cameraStarting && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#09090B]/90 p-5 text-xs text-[var(--text-secondary)]">
                            <div className="h-24 w-56 rounded-2xl obsidian-skeleton" />
                            <span className="font-medium">Uruchamianie tylnego aparatu...</span>
                          </div>
                        )}

                        {lookingUpBarcode && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#09090B]/92 p-5 text-xs text-[var(--text-primary)]">
                            <div className="w-full max-w-xs space-y-2.5">
                              <div className="h-4 w-44 mx-auto rounded-lg obsidian-skeleton" />
                              <div className="h-3 w-32 mx-auto rounded-md obsidian-skeleton" />
                            </div>
                            <span className="text-[var(--text-secondary)]">
                              Szukanie produktu w Open Food Facts...
                            </span>
                          </div>
                        )}

                        {!cameraActive && !cameraStarting && !lookingUpBarcode && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[var(--bg-canvas)]/95 p-4 text-center">
                            <Barcode className="h-8 w-8 text-[var(--text-muted)]" />
                            <p className="text-xs text-[var(--text-secondary)]">
                              Podgląd kamery jest wyłączony
                            </p>
                            <button
                              type="button"
                              onClick={() => void startLiveBarcodeCamera()}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Uruchom kamerę</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Gallery upload & Manual EAN fallback */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          ref={barcodeGalleryRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleBarcodeImageFile(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => barcodeGalleryRef.current?.click()}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                          <span>Skanuj kod ze zdjęcia z galerii</span>
                        </button>

                        {cameraActive && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Nakieruj na kod EAN-13 / EAN-8
                          </span>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleBarcodeDetected(manualEan);
                        }}
                        className="flex gap-2"
                      >
                        <label htmlFor="manual-ean-input" className="sr-only">
                          Kod kreskowy EAN
                        </label>
                        <input
                          id="manual-ean-input"
                          type="text"
                          inputMode="numeric"
                          value={manualEan}
                          onChange={(e) =>
                            setManualEan(sanitizeBarcode(e.target.value))
                          }
                          placeholder="Lub wpisz kod EAN ręcznie (np. 5900512300108)..."
                          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={manualEan.length < 6 || lookingUpBarcode}
                          className="min-h-[42px] shrink-0 rounded-xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] disabled:opacity-40"
                        >
                          Szukaj
                        </button>
                      </form>
                    </div>
                  )}

                  {cameraError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>{cameraError}</span>
                    </div>
                  )}

                  {/* Editable Barcode Preview Card */}
                  {barcodeResult && (
                    <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/80 p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            barcodeResult.found
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          <Barcode className="h-3.5 w-3.5" />
                          <span>
                            {barcodeResult.found
                              ? `Znaleziono · EAN ${barcodeResult.barcode}`
                              : `Nie znaleziono kodu ${barcodeResult.barcode} — wpisz nazwę`}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setBarcodeResult(null);
                            void startLiveBarcodeCamera();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Skanuj inny</span>
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor="barcode-product-name"
                          className="mb-1 block text-xs text-[var(--text-secondary)]"
                        >
                          Nazwa produktu
                        </label>
                        <input
                          id="barcode-product-name"
                          type="text"
                          autoFocus={!barcodeResult.found}
                          value={barcodeName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBarcodeName(val);
                            const auto = autoCategorizePolishProduct(val);
                            if (auto) setBarcodeCategory(auto);
                          }}
                          placeholder="Wpisz nazwę produktu..."
                          maxLength={80}
                          className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-3 min-w-0">
                          <label
                            htmlFor="barcode-qty"
                            className="mb-1 block text-xs text-[var(--text-secondary)]"
                          >
                            Ilość
                          </label>
                          <input
                            id="barcode-qty"
                            type="text"
                            inputMode="decimal"
                            value={barcodeQty}
                            onChange={(e) => setBarcodeQty(e.target.value)}
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-center text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="col-span-4 min-w-0">
                          <label
                            htmlFor="barcode-unit"
                            className="mb-1 block text-xs text-[var(--text-secondary)]"
                          >
                            Jednostka
                          </label>
                          <select
                            id="barcode-unit"
                            value={barcodeUnit}
                            onChange={(e) =>
                              setBarcodeUnit(e.target.value as ShoppingUnit)
                            }
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-2 text-base text-[var(--text-primary)]"
                          >
                            {SHOPPING_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-5 min-w-0">
                          <label
                            htmlFor="barcode-cat"
                            className="mb-1 block text-xs text-[var(--text-secondary)]"
                          >
                            Kategoria
                          </label>
                          <select
                            id="barcode-cat"
                            value={barcodeCategory}
                            onChange={(e) =>
                              setBarcodeCategory(
                                e.target.value as ShoppingCategory
                              )
                            }
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-base text-[var(--text-primary)]"
                          >
                            {SHOPPING_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Two 1-tap action buttons */}
                      <div className="grid gap-2 pt-1 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={savingBarcodeAction !== null}
                          onClick={() => void handleBarcodeSave('shopping')}
                          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {savingBarcodeAction === 'shopping' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ShoppingBag className="h-4 w-4" />
                          )}
                          <span>Dodaj do listy zakupów</span>
                        </button>

                        <button
                          type="button"
                          disabled={savingBarcodeAction !== null}
                          onClick={() => void handleBarcodeSave('pantry')}
                          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {savingBarcodeAction === 'pantry' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <PackagePlus className="h-4 w-4" />
                          )}
                          <span>Wrzuć prosto do spiżarni</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 2: SKANER AI (Gemini Vision)                          */}
              {/* ========================================================= */}
              {tab === 'ai' && (
                <div className="space-y-4">
                  {/* Three AI Mode Chips */}
                  <div className="space-y-2">
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-label="Tryb rozpoznawania obrazu AI"
                    >
                      {AI_MODES.map((m) => {
                        const active = aiMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setAiMode(m.id);
                              setScannedItems(null);
                              setScannedReceipt(null);
                              if (compressedImage && hasApiKey) {
                                void runGeminiOnCompressed(compressedImage, m.id);
                              }
                            }}
                            aria-pressed={active}
                            className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {AI_MODES.find((m) => m.id === aiMode)?.hint}
                    </p>
                  </div>

                  {/* Missing API key graceful Polish warning + quick BYOK modal trigger */}
                  {!hasApiKey && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <span>
                          Dodaj swój klucz Gemini API, aby uruchomić rozpoznawanie obrazu AI. Aparat i galeria działają poniżej.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openApiKeyModal({
                            reason:
                              'Dodaj swój klucz Gemini API, aby uruchomić Skaner AI (produkty, lodówka, paragony).',
                            onKeySaved: () => {
                              setAiError(null);
                              if (compressedImage) {
                                void runGeminiOnCompressed(compressedImage, aiMode);
                              }
                            },
                          })
                        }
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
                      >
                        <span>Dodaj klucz API</span>
                      </button>
                    </div>
                  )}

                  {/* Camera Capture & Gallery Upload (always usable!) */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      ref={aiCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleAiFileChosen(f);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={aiGalleryInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleAiFileChosen(f);
                        e.target.value = '';
                      }}
                    />

                    <button
                      type="button"
                      disabled={analyzingAi}
                      onClick={() => aiCameraInputRef.current?.click()}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[var(--accent-solid)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <Camera className="h-4 w-4 shrink-0" />
                      <span>Zrób zdjęcie</span>
                    </button>

                    <button
                      type="button"
                      disabled={analyzingAi}
                      onClick={() => aiGalleryInputRef.current?.click()}
                      className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] disabled:opacity-50"
                    >
                      <ImagePlus className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <span>Wybierz z galerii</span>
                    </button>
                  </div>

                  {/* Image Preview Card */}
                  {compressedImage && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={compressedImage.previewDataUrl}
                          alt="Podgląd skanowanego zdjęcia"
                          className="h-14 w-14 shrink-0 rounded-xl border border-[var(--border-strong)] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            Zdjęcie skompresowane ({compressedImage.sizeKb} KB)
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {analyzingAi
                              ? 'Analizowanie obrazu przez Gemini AI...'
                              : 'Gotowe do analizy'}
                          </p>
                        </div>
                      </div>

                      {!analyzingAi && (
                        <button
                          type="button"
                          onClick={() =>
                            void runGeminiOnCompressed(compressedImage, aiMode)
                          }
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Ponów</span>
                        </button>
                      )}
                    </div>
                  )}

                  {analyzingAi && (
                    <AiContentSkeleton label="Gemini AI odczytuje produkty ze zdjęcia..." />
                  )}

                  {aiError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  {/* AI RESULT A: Product / Note / Fridge Checklist */}
                  {scannedItems && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Wykryte pozycje ({scannedItems.length})
                        </h3>
                        <span className="text-xs text-[var(--text-secondary)]">
                          Odznacz to, czego nie chcesz dodawać
                        </span>
                      </div>

                      {scannedItems.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Nie rozpoznano żadnych produktów na tym zdjęciu. Spróbuj zrobić bliższe ujęcie.
                        </p>
                      ) : (
                        <>
                          <ul className="divide-y divide-[var(--border-subtle)]">
                            {scannedItems.map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center gap-2.5 py-2.5"
                              >
                                <button
                                  type="button"
                                  aria-pressed={item.selected}
                                  onClick={() =>
                                    setScannedItems((prev) =>
                                      prev
                                        ? prev.map((entry) =>
                                            entry.id === item.id
                                              ? {
                                                  ...entry,
                                                  selected: !entry.selected,
                                                }
                                              : entry
                                          )
                                        : prev
                                    )
                                  }
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                    item.selected
                                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-transparent'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </button>

                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) =>
                                    setScannedItems((prev) =>
                                      prev
                                        ? prev.map((entry) =>
                                            entry.id === item.id
                                              ? { ...entry, name: e.target.value }
                                              : entry
                                          )
                                        : prev
                                    )
                                  }
                                  className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-sm text-[var(--text-primary)]"
                                />

                                <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)]">
                                  {item.quantity} {item.unit}
                                </span>
                              </li>
                            ))}
                          </ul>

                          <button
                            type="button"
                            disabled={
                              savingAiAction ||
                              scannedItems.filter((i) => i.selected).length === 0
                            }
                            onClick={() => void handleSaveSelectedAiItems()}
                            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] disabled:opacity-40"
                          >
                            {savingAiAction ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ShoppingBag className="h-4 w-4" />
                            )}
                            <span>
                              Dodaj zaznaczone do zakupów (
                              {scannedItems.filter((i) => i.selected).length})
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* AI RESULT B: Receipt ("Paragon ze sklepu") Card */}
                  {scannedReceipt && (
                    <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/80 p-4 space-y-3.5">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-[var(--accent)]" />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Odczytany paragon
                        </h3>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="col-span-2 space-y-1 text-xs">
                          <span className="text-[var(--text-secondary)]">Sklep</span>
                          <input
                            type="text"
                            value={scannedReceipt.storeName}
                            onChange={(e) =>
                              setScannedReceipt((prev) =>
                                prev
                                  ? { ...prev, storeName: e.target.value }
                                  : prev
                              )
                            }
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                          />
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="text-[var(--text-secondary)]">
                            Suma (PLN)
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={scannedReceipt.totalAmountPln}
                            onChange={(e) =>
                              setScannedReceipt((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      totalAmountPln: Number(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                          />
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="text-[var(--text-secondary)]">Data</span>
                          <input
                            type="date"
                            value={scannedReceipt.date}
                            onChange={(e) =>
                              setScannedReceipt((prev) =>
                                prev ? { ...prev, date: e.target.value } : prev
                              )
                            }
                            className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                          />
                        </label>
                      </div>

                      {scannedReceipt.items.length > 0 && (
                        <div className="max-h-40 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs space-y-1">
                          {scannedReceipt.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 py-0.5"
                            >
                              <span className="truncate text-[var(--text-primary)]">
                                {item.name}
                              </span>
                              <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                                {item.quantity} {item.unit}
                                {item.isFood ? ' · jedzenie' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Optional checkbox: transfer food items to pantry_items */}
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs">
                        <input
                          type="checkbox"
                          checked={syncReceiptFoodToPantry}
                          onChange={(e) =>
                            setSyncReceiptFoodToPantry(e.target.checked)
                          }
                          className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                        />
                        <span className="text-[var(--text-primary)] leading-snug">
                          Przenieś jedzenie z paragonu do spiżarni (PulseForge)
                          <span className="block text-[11px] text-[var(--text-secondary)]">
                            Wykryto{' '}
                            {scannedReceipt.items.filter((i) => i.isFood).length}{' '}
                            produktów spożywczych
                          </span>
                        </span>
                      </label>

                      <button
                        type="button"
                        disabled={savingAiAction}
                        onClick={() => void handleSaveScannedReceipt()}
                        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {savingAiAction ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Receipt className="h-4 w-4" />
                        )}
                        <span>Zapisz jako wydatek</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
