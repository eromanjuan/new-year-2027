import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useExperience } from '../lib/store';
import { IconCheck } from './ui/Icons';

/** Auto-dismissing feedback pill (share confirmation, fullscreen fallback…). */
export function Toast() {
  const toast = useExperience((s) => s.toast);
  const dismiss = useExperience((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => dismiss(toast.id), 3600);
    return () => window.clearTimeout(id);
  }, [toast, dismiss]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[5.5rem] z-[70] flex justify-center px-4 sm:bottom-[6.2rem]"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="flex max-w-[92vw] items-center gap-2.5 rounded-full border border-[#ffd66b]/40 bg-[#0b0d24]/92 px-5 py-3 text-center font-sans text-xs font-medium tracking-wide text-[#ffeab8] shadow-[0_18px_44px_rgba(0,0,0,0.6),0_0_28px_rgba(255,196,76,0.18)] backdrop-blur-xl"
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <IconCheck className="h-4 w-4 shrink-0 text-[#ffd66b]" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
