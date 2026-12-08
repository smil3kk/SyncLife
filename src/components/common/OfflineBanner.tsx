import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <AnimatePresence>
      {isOffline && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          className="border-b border-amber-400/25 bg-amber-500/12 px-4 py-2 text-center text-xs font-medium text-amber-200"
        >
          <div className="mx-auto flex max-w-5xl items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>Tryb offline – zmiany zapiszą się po powrocie sieci</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
