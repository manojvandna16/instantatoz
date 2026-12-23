'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';

const DISMISS_KEY = 'instantatoz_pwa_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function InstallPwaBanner() {
  const { t } = useLang();
  const { isInstalled, isIos, deferredPrompt, triggerInstall } = usePwa();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      const dismissedRaw = localStorage.getItem(DISMISS_KEY);
      if (dismissedRaw && Date.now() - Number(dismissedRaw) < DISMISS_TTL_MS) {
        setDismissed(true);
        return;
      }
    } catch {
      // ignore storage errors
    }
    setDismissed(false);
  }, []);

  if (isInstalled || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed bottom-20 lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40">
      <div className="bg-slate-900 text-white rounded-2xl shadow-xl border border-slate-700/70 p-3.5 flex items-center gap-3">
        <img
          src="/icons/icon-192.png"
          alt="InstantAtoz"
          className="w-10 h-10 rounded-xl object-contain bg-white shrink-0"
        />

        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold leading-tight">
            {t('Install Instantatoz App', 'Instantatoz ऐप इंस्टॉल करें')}
          </p>
          {isIos && !deferredPrompt ? (
            <p className="text-[11px] text-slate-300 mt-0.5 flex items-center gap-1">
              {t('Tap', 'दबाएँ')} <Share className="w-3 h-3 inline text-blue-400" />{' '}
              {t('then "Add to Home Screen"', 'फिर "Add to Home Screen"')}
            </p>
          ) : (
            <p className="text-[11px] text-slate-300 mt-0.5">
              {t('Fast booking, live OTP & job alerts', 'आसान बुकिंग, लाइव OTP और अलर्ट पाएं')}
            </p>
          )}
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={() => triggerInstall()}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {t('Install', 'इंस्टॉल')}
          </button>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-1.5 text-slate-400 hover:text-white rounded-lg shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
