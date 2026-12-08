interface WatermarkProps {
  className?: string;
}

/**
 * Subtelny znak wodny „SyncLife · by smil3k”.
 * Renderowany w normalnym przepływie dokumentu (bez position: fixed/absolute),
 * dzięki czemu nigdy nie nachodzi na przyciski ani nawigację.
 */
export function Watermark({ className = '' }: WatermarkProps) {
  return (
    <p
      aria-hidden="true"
      className={`pointer-events-none select-none text-center text-[11px] font-medium tracking-[0.04em] text-[var(--text-primary)] opacity-45 ${className}`}
    >
      SyncLife · by smil3k
    </p>
  );
}
