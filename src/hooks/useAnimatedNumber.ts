import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly interpolates a numeric KPI toward `targetValue` using
 * `requestAnimationFrame` with an ease-out cubic curve (`1 - (1 - t)^3`).
 * Immediately jumps to `targetValue` when `prefers-reduced-motion` is enabled.
 */
export function useAnimatedNumber(
  targetValue: number,
  duration = 600
): number {
  const safeTarget = Number.isFinite(targetValue) ? targetValue : 0;
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? safeTarget : 0
  );
  const currentValueRef = useRef<number>(
    prefersReducedMotion() ? safeTarget : 0
  );

  useEffect(() => {
    if (prefersReducedMotion() || duration <= 0) {
      currentValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const from = currentValueRef.current;
    const delta = safeTarget - from;
    if (Math.abs(delta) < 0.001) {
      currentValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    let startTime: number | null = null;

    const step = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp;
      }
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Ease-out cubic curve
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + delta * eased;
      currentValueRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [safeTarget, duration]);

  return displayValue;
}
