import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Camera,
  Check,
  Droplets,
  Flame,
  Image as ImageIcon,
  Loader2,
  Plus,
  Settings2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { MonthlyMeterReading, UtilityRates } from '../../types/synclife';
import type { SaveMonthlyMeterPayload } from '../../services/syncLifeFirestore';
import { formatPln } from '../../utils/householdLogic';
import {
  buildLastSixMonthsChartData,
  computeMonthlyConsumptionHistory,
  DEFAULT_UTILITY_RATES,
  formatPolishMonthLabel,
  getCurrentMonthKey,
} from '../../utils/metersHelpers';
import { compressImageForVision } from '../../services/aiService';

interface MetersViewProps {
  readings: MonthlyMeterReading[];
  utilityRates: UtilityRates;
  onSaveReading: (payload: SaveMonthlyMeterPayload) => void | Promise<void>;
  onDeleteReading: (monthId: string) => void | Promise<void>;
  onUploadPhoto: (month: string, file: File) => Promise<string>;
  onUpdateUtilityRates: (rates: UtilityRates) => void | Promise<void>;
}

type ChartMetric = 'both' | 'electricity' | 'water';

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return Number.NaN;
  return Math.round(num * 100) / 100;
}

export function MetersView({
  readings,
  utilityRates,
  onSaveReading,
  onDeleteReading,
  onUploadPhoto,
  onUpdateUtilityRates,
}: MetersViewProps) {
  const effectiveRates: UtilityRates = utilityRates ?? DEFAULT_UTILITY_RATES;

  // Computed chronological consumption & cost history
  const computedAsc = useMemo(
    () => computeMonthlyConsumptionHistory(readings, effectiveRates),
    [readings, effectiveRates]
  );
  const computedDesc = useMemo(() => [...computedAsc].reverse(), [computedAsc]);
  const latestUsage = computedDesc[0] ?? null;
  const chartPoints = useMemo(
    () => buildLastSixMonthsChartData(computedAsc),
    [computedAsc]
  );

  const [chartMetric, setChartMetric] = useState<ChartMetric>('both');

  // Monthly Meter Entry Form state
  const [month, setMonth] = useState<string>(getCurrentMonthKey());
  const [electricityInput, setElectricityInput] = useState('');
  const [coldWaterInput, setColdWaterInput] = useState('');
  const [hotWaterInput, setHotWaterInput] = useState('');
  const [heatingInput, setHeatingInput] = useState('');
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingReading, setSavingReading] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Configurable Unit Prices Panel ("Stawki za media w zł")
  const [editingRates, setEditingRates] = useState(false);
  const [rateElec, setRateElec] = useState(String(effectiveRates.electricityPln));
  const [rateCold, setRateCold] = useState(String(effectiveRates.coldWaterPln));
  const [rateHot, setRateHot] = useState(String(effectiveRates.hotWaterPln));
  const [rateHeat, setRateHeat] = useState(String(effectiveRates.heatingPln));
  const [savingRates, setSavingRates] = useState(false);

  // Lightbox for viewing a saved meter photo
  const [lightboxReading, setLightboxReading] = useState<MonthlyMeterReading | null>(
    null
  );

  useEffect(() => {
    if (!editingRates) {
      setRateElec(String(effectiveRates.electricityPln));
      setRateCold(String(effectiveRates.coldWaterPln));
      setRateHot(String(effectiveRates.hotWaterPln));
      setRateHeat(String(effectiveRates.heatingPln));
    }
  }, [effectiveRates, editingRates]);

  // Pre-fill form when switching month selector to an existing month
  useEffect(() => {
    const match = readings.find((r) => r.month === month);
    if (match) {
      setElectricityInput(
        match.electricityKwh !== null ? String(match.electricityKwh) : ''
      );
      setColdWaterInput(match.coldWaterM3 !== null ? String(match.coldWaterM3) : '');
      setHotWaterInput(match.hotWaterM3 !== null ? String(match.hotWaterM3) : '');
      setHeatingInput(match.heatingGj !== null ? String(match.heatingGj) : '');
      setExistingPhotoUrl(match.photoUrl);
    } else {
      setElectricityInput('');
      setColdWaterInput('');
      setHotWaterInput('');
      setHeatingInput('');
      setExistingPhotoUrl(null);
    }
    setPendingPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoSizeKb(null);
    setFormError(null);
  }, [month, readings]);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageForVision(file, 1280, 0.78);
      setPendingPhotoFile(file);
      setPhotoPreviewUrl(compressed.previewDataUrl);
      setPhotoSizeKb(compressed.sizeKb);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Nie udało się wczytać zdjęcia licznika.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitReading = async (e: React.FormEvent) => {
    e.preventDefault();
    const elec = parseOptionalNumber(electricityInput);
    const cold = parseOptionalNumber(coldWaterInput);
    const hot = parseOptionalNumber(hotWaterInput);
    const heat = parseOptionalNumber(heatingInput);

    if (
      Number.isNaN(elec) ||
      Number.isNaN(cold) ||
      Number.isNaN(hot) ||
      Number.isNaN(heat)
    ) {
      setFormError('Wpisz poprawne wartości liczbowe większe lub równe zero.');
      return;
    }

    if (elec === null && cold === null && hot === null && heat === null) {
      setFormError('Uzupełnij stan przynajmniej jednego licznika przed zapisaniem.');
      return;
    }

    setFormError(null);
    setSavingReading(true);
    try {
      let finalPhotoUrl = existingPhotoUrl;
      if (pendingPhotoFile) {
        finalPhotoUrl = await onUploadPhoto(month, pendingPhotoFile);
      }

      await onSaveReading({
        month,
        electricityKwh: elec,
        coldWaterM3: cold,
        hotWaterM3: hot,
        heatingGj: heat,
        photoUrl: finalPhotoUrl,
      });

      setPendingPhotoFile(null);
      setPhotoPreviewUrl(null);
      setPhotoSizeKb(null);
      setSavedToast(`Zapisano odczyt za ${formatPolishMonthLabel(month)}!`);
      window.setTimeout(() => setSavedToast(null), 3200);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać odczytu liczników.'
      );
    } finally {
      setSavingReading(false);
    }
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    const eVal = Number(rateElec.replace(',', '.'));
    const cVal = Number(rateCold.replace(',', '.'));
    const hVal = Number(rateHot.replace(',', '.'));
    const gVal = Number(rateHeat.replace(',', '.'));

    if (
      !Number.isFinite(eVal) ||
      !Number.isFinite(cVal) ||
      !Number.isFinite(hVal) ||
      !Number.isFinite(gVal) ||
      eVal < 0 ||
      cVal < 0 ||
      hVal < 0 ||
      gVal < 0
    ) {
      return;
    }

    setSavingRates(true);
    try {
      await onUpdateUtilityRates({
        electricityPln: Math.round(eVal * 100) / 100,
        coldWaterPln: Math.round(cVal * 100) / 100,
        hotWaterPln: Math.round(hVal * 100) / 100,
        heatingPln: Math.round(gVal * 100) / 100,
      });
      setEditingRates(false);
    } finally {
      setSavingRates(false);
    }
  };

  const maxElec = Math.max(1, ...chartPoints.map((p) => p.electricityKwh));
  const maxWater = Math.max(1, ...chartPoints.map((p) => p.waterM3));

  return (
    <div className="space-y-5">
      {/* Saved confirmation toast */}
      <AnimatePresence>
        {savedToast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-200"
          >
            <Check className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{savedToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* 1. LATEST CONSUMPTION SUMMARY + >20% SPIKE ALERT + RATES TOGGLE   */}
      {/* ================================================================= */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              {latestUsage
                ? `Ostatni okres: ${formatPolishMonthLabel(latestUsage.reading.month)}`
                : 'Brak zapisanych odczytów'}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--accent)] tabular-nums">
              {latestUsage?.estimatedCostPln !== null && latestUsage
                ? `~${formatPln(latestUsage.estimatedCostPln)}`
                : '— zł'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Szacowany koszt mediów na podstawie różnicy odczytów
            </p>
          </div>

          <button
            type="button"
            onClick={() => setEditingRates((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Settings2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Stawki za media w zł</span>
          </button>
        </div>

        {/* >20% Usage Spike Amber Warning Banner */}
        {latestUsage?.hasHighUsageWarning && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/12 p-3.5 text-xs text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <p className="font-semibold text-amber-100">
                Uwaga: zużycie wyższe o ponad 20% niż w zeszłym miesiącu!
              </p>
              {latestUsage.spikeReasons.length > 0 && (
                <p className="mt-0.5 text-amber-200/85">
                  Wzrost dotyczy: {latestUsage.spikeReasons.join(', ')} — warto sprawdzić rozliczenie zaliczek.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Latest Month Exact Delta Tiles */}
        {latestUsage && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
              <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Zap className="h-3 w-3 text-amber-400" />
                <span>Prąd</span>
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                {latestUsage.electricityDelta !== null
                  ? `+${latestUsage.electricityDelta} kWh`
                  : '—'}
              </p>
              {latestUsage.reading.electricityKwh !== null && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  Stan: {latestUsage.reading.electricityKwh}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
              <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Droplets className="h-3 w-3 text-sky-400" />
                <span>Woda zimna</span>
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                {latestUsage.coldWaterDelta !== null
                  ? `+${latestUsage.coldWaterDelta} m³`
                  : '—'}
              </p>
              {latestUsage.reading.coldWaterM3 !== null && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  Stan: {latestUsage.reading.coldWaterM3}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
              <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Droplets className="h-3 w-3 text-rose-400" />
                <span>Woda ciepła</span>
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                {latestUsage.hotWaterDelta !== null
                  ? `+${latestUsage.hotWaterDelta} m³`
                  : '—'}
              </p>
              {latestUsage.reading.hotWaterM3 !== null && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  Stan: {latestUsage.reading.hotWaterM3}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
              <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Flame className="h-3 w-3 text-orange-400" />
                <span>Ogrzewanie</span>
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                {latestUsage.heatingDelta !== null
                  ? `+${latestUsage.heatingDelta} GJ`
                  : '—'}
              </p>
              {latestUsage.reading.heatingGj !== null && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  Stan: {latestUsage.reading.heatingGj}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Collapsible Configurable Unit Prices Panel ("Stawki za media w zł") */}
        <AnimatePresence>
          {editingRates && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={(e) => void handleSaveRates(e)}
              className="overflow-hidden border-t border-[var(--border-subtle)] pt-4 space-y-3"
            >
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Stawki za media w zł (synchronizowane dla mieszkania)
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Prąd (zł/kWh)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={rateElec}
                    onChange={(e) => setRateElec(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Woda zimna (zł/m³)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={rateCold}
                    onChange={(e) => setRateCold(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Woda ciepła (zł/m³)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={rateHot}
                    onChange={(e) => setRateHot(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Ogrzewanie (zł/GJ)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={rateHeat}
                    onChange={(e) => setRateHeat(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRates(false)}
                  className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={savingRates}
                  className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                >
                  {savingRates ? 'Zapisywanie...' : 'Zapisz stawki'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </section>

      {/* ================================================================= */}
      {/* 2. MONTHLY METER ENTRY FORM + OPTIONAL PHOTO UPLOAD               */}
      {/* ================================================================= */}
      <form
        onSubmit={(e) => void handleSubmitReading(e)}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Zapisz miesięczny odczyt liczników
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Wybierz miesiąc i wpisz bieżące wskazania — koszt policzy się automatycznie
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="meter-month-input" className="text-xs text-[var(--text-secondary)]">
              Miesiąc:
            </label>
            <input
              id="meter-month-input"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="space-y-1">
            <span className="block text-xs text-[var(--text-secondary)]">
              Prąd (kWh)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={electricityInput}
              onChange={(e) => setElectricityInput(e.target.value)}
              placeholder="np. 4952.0"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-xs text-[var(--text-secondary)]">
              Woda zimna (m³)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={coldWaterInput}
              onChange={(e) => setColdWaterInput(e.target.value)}
              placeholder="np. 143.6"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-xs text-[var(--text-secondary)]">
              Woda ciepła (m³)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={hotWaterInput}
              onChange={(e) => setHotWaterInput(e.target.value)}
              placeholder="np. 89.4"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-xs text-[var(--text-secondary)]">
              Ogrzewanie (GJ / jedn.)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={heatingInput}
              onChange={(e) => setHeatingInput(e.target.value)}
              placeholder="np. 14.3"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>

        {/* Optional Meter Photo Picker */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
            >
              <Camera className="h-4 w-4 text-[var(--accent)]" />
              <span>
                {photoPreviewUrl || existingPhotoUrl
                  ? 'Zmień zdjęcie licznika'
                  : 'Dodaj zdjęcie licznika'}
              </span>
            </button>

            {(photoPreviewUrl || existingPhotoUrl) && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
                <img
                  src={photoPreviewUrl ?? existingPhotoUrl ?? ''}
                  alt="Podgląd zdjęcia licznika"
                  className="h-8 w-8 rounded-lg object-cover"
                />
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {photoSizeKb ? `Gotowe (${photoSizeKb} KB)` : 'Zapisane zdjęcie'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPendingPhotoFile(null);
                    setPhotoPreviewUrl(null);
                    setPhotoSizeKb(null);
                    setExistingPhotoUrl(null);
                  }}
                  aria-label="Usuń zdjęcie"
                  className="text-[var(--text-muted)] hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingReading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto"
          >
            {savingReading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Zapisywanie...</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>Zapisz odczyt</span>
              </>
            )}
          </button>
        </div>

        {formError && (
          <p role="alert" className="text-xs text-rose-400">
            {formError}
          </p>
        )}
      </form>

      {/* ================================================================= */}
      {/* 3. VISUAL 6-MONTH BAR CHART (SVG / TAILWIND) + HISTORY LIST       */}
      {/* ================================================================= */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Zużycie — ostatnie 6 miesięcy
            </h3>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
            {(
              [
                { id: 'both', label: 'Oba' },
                { id: 'electricity', label: 'Prąd' },
                { id: 'water', label: 'Woda' },
              ] as { id: ChartMetric; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartMetric(opt.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  chartMetric === opt.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {chartPoints.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-6 text-center text-xs text-[var(--text-secondary)]">
            Dodaj odczyty z co najmniej 2 miesięcy, aby zobaczyć wykres zużycia prądu i wody.
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-3">
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
              {(chartMetric === 'both' || chartMetric === 'electricity') && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                  <span>Prąd (kWh)</span>
                </span>
              )}
              {(chartMetric === 'both' || chartMetric === 'water') && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
                  <span>Woda łącznie (m³)</span>
                </span>
              )}
            </div>

            {/* Clean Lightweight Responsive Bar Chart */}
            <div className="grid grid-cols-6 items-end gap-2 pt-2 sm:gap-3">
              {chartPoints.map((pt) => {
                const elecHeight = Math.max(
                  8,
                  Math.round((pt.electricityKwh / maxElec) * 100)
                );
                const waterHeight = Math.max(
                  8,
                  Math.round((pt.waterM3 / maxWater) * 100)
                );

                return (
                  <div
                    key={pt.month}
                    className="flex flex-col items-center gap-1.5 min-w-0"
                  >
                    <div className="flex h-32 w-full items-end justify-center gap-1">
                      {(chartMetric === 'both' || chartMetric === 'electricity') && (
                        <div className="flex h-full flex-1 flex-col items-center justify-end">
                          <span className="mb-1 font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                            {Math.round(pt.electricityKwh)}
                          </span>
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${elecHeight}%` }}
                            transition={{ duration: 0.35 }}
                            title={`${pt.shortLabel} · Prąd: ${pt.electricityKwh} kWh`}
                            className={`w-full max-w-[20px] rounded-t-md ${
                              pt.hasSpike ? 'bg-amber-400' : 'bg-amber-400/80'
                            }`}
                          />
                        </div>
                      )}

                      {(chartMetric === 'both' || chartMetric === 'water') && (
                        <div className="flex h-full flex-1 flex-col items-center justify-end">
                          <span className="mb-1 font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                            {pt.waterM3.toFixed(1)}
                          </span>
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${waterHeight}%` }}
                            transition={{ duration: 0.35 }}
                            title={`${pt.shortLabel} · Woda: ${pt.waterM3} m³`}
                            className="w-full max-w-[20px] rounded-t-md bg-sky-400/85"
                          />
                        </div>
                      )}
                    </div>

                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {pt.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable History List */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-[var(--text-secondary)]">
            Historia odczytów ({computedDesc.length})
          </h4>

          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
            {computedDesc.map((entry) => {
              const r = entry.reading;
              return (
                <article
                  key={r.id}
                  className={`rounded-2xl border bg-[var(--bg-canvas)]/70 p-3.5 transition-colors ${
                    entry.hasHighUsageWarning
                      ? 'border-amber-500/35'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {formatPolishMonthLabel(r.month)}
                        </p>
                        {entry.estimatedCostPln !== null && (
                          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                            ~{formatPln(entry.estimatedCostPln)}
                          </span>
                        )}
                        {entry.hasHighUsageWarning && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/18 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                            <AlertTriangle className="h-3 w-3" />
                            +20%+
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {r.electricityKwh !== null && (
                          <span>
                            Prąd: {r.electricityKwh} kWh
                            {entry.electricityDelta !== null
                              ? ` (+${entry.electricityDelta})`
                              : ''}
                          </span>
                        )}
                        {r.coldWaterM3 !== null && (
                          <span>
                            Zimna: {r.coldWaterM3} m³
                            {entry.coldWaterDelta !== null
                              ? ` (+${entry.coldWaterDelta})`
                              : ''}
                          </span>
                        )}
                        {r.hotWaterM3 !== null && (
                          <span>
                            Ciepła: {r.hotWaterM3} m³
                            {entry.hotWaterDelta !== null
                              ? ` (+${entry.hotWaterDelta})`
                              : ''}
                          </span>
                        )}
                        {r.heatingGj !== null && (
                          <span>
                            CO: {r.heatingGj} GJ
                            {entry.heatingDelta !== null
                              ? ` (+${entry.heatingDelta})`
                              : ''}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {r.recordedByName ?? 'Domownik'} · {r.recordedAt}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {r.photoUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxReading(r)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:opacity-90"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>Zdjęcie</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteReading(r.id)}
                        aria-label={`Usuń odczyt za ${formatPolishMonthLabel(r.month)}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SAVED METER PHOTO LIGHTBOX MODAL */}
      <AnimatePresence>
        {lightboxReading && lightboxReading.photoUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="meter-photo-lightbox-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxReading(null)}
              className="fixed inset-0 bg-black/85 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
                <h3
                  id="meter-photo-lightbox-title"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  Zdjęcie licznika · {formatPolishMonthLabel(lightboxReading.month)}
                </h3>
                <button
                  type="button"
                  onClick={() => setLightboxReading(null)}
                  aria-label="Zamknij podgląd zdjęcia"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-4">
                <img
                  src={lightboxReading.photoUrl}
                  alt={`Zdjęcie licznika z ${formatPolishMonthLabel(lightboxReading.month)}`}
                  className="max-h-[70vh] w-full rounded-2xl object-contain bg-black/40"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
