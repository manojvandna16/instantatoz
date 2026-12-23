'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Share, X, Smartphone, ArrowRight } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaContextValue {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isMobile: boolean;
  isIos: boolean;
  showGuide: boolean;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
  triggerInstall: () => Promise<'prompted' | 'installed' | 'guide'>;
  handleLetsStart: (targetHref?: string) => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { t } = useLang();

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as any).standalone);
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent || '';
    setIsIos(/iphone|ipad|ipod/i.test(ua));
    setIsMobile(/android|iphone|ipad|ipod|mobile/i.test(ua) || window.innerWidth < 768);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<'prompted' | 'installed' | 'guide'> => {
    if (isInstalled) return 'installed';
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
        }
        return 'prompted';
      } catch {
        // Fallback to manual guide modal
      }
    }
    setShowGuide(true);
    return 'guide';
  }, [isInstalled, deferredPrompt]);

  const handleLetsStart = useCallback(
    async (targetHref = '/app') => {
      if (isInstalled) {
        router.push(targetHref);
        return;
      }
      if (isMobile) {
        if (deferredPrompt) {
          try {
            await deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice.outcome === 'accepted') {
              setIsInstalled(true);
              setDeferredPrompt(null);
            }
          } catch {
            // proceed into WebApp
          }
          router.push(targetHref);
          return;
        }
        // Mobile browser where native beforeinstallprompt isn't available (e.g. iOS Safari or already dismissed)
        setPendingNavHref(targetHref);
        setShowGuide(true);
        return;
      }

      router.push(targetHref);
    },
    [isInstalled, isMobile, deferredPrompt, router]
  );

  const openInstallGuide = useCallback(() => {
    setPendingNavHref(null);
    setShowGuide(true);
  }, []);

  const closeInstallGuide = useCallback(() => {
    setShowGuide(false);
    const dest = pendingNavHref;
    setPendingNavHref(null);
    if (dest) router.push(dest);
  }, [pendingNavHref, router]);

  return (
    <PwaContext.Provider
      value={{
        deferredPrompt,
        isInstalled,
        isMobile,
        isIos,
        showGuide,
        openInstallGuide,
        closeInstallGuide,
        triggerInstall,
        handleLetsStart,
      }}
    >
      {children}

      {showGuide && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-gray-900">
                    {t('Install Instantatoz WebApp', 'Instantatoz ऐप फोन में सेव करें')}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {t('Works like a native phone app — 1-tap launch', 'बिना Play Store के सीधे होम स्क्रीन पर ऐप जुड़ जाएगा')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeInstallGuide}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIos ? (
              <div className="bg-blue-50 rounded-2xl p-4 space-y-2 text-sm text-blue-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <Share className="w-4 h-4 text-blue-600" />
                  {t('On iPhone / iPad Safari:', 'iPhone / iPad Safari पर:')}
                </p>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm">
                  <li>{t('Tap the Share (↑) button at the bottom of Safari.', 'Safari में नीचे Share (↑) बटन दबाएँ।')}</li>
                  <li>{t('Scroll and tap "Add to Home Screen".', '"Add to Home Screen" चुनें।')}</li>
                  <li>{t('Tap "Add" — Instantatoz saves to your home screen!', '"Add" दबाएँ — होम स्क्रीन पर ऐप जुड़ जाएगा!')}</li>
                </ol>
              </div>
            ) : (
              <div className="bg-blue-50 rounded-2xl p-4 space-y-2 text-sm text-blue-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-blue-600" />
                  {t('Add Instantatoz to Phone Home Screen:', 'Android Chrome पर ऐप डाउनलोड / सेव करें:')}
                </p>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm">
                  <li>{t('Tap Chrome Menu (⋮) in top right (or Install icon).', 'ऊपर दाईं ओर 3-डॉट मेनू (⋮) या Install आइकन दबाएँ।')}</li>
                  <li>{t('Select "Install app" or "Add to Home screen".', '"Install app" या "Add to Home screen" चुनें।')}</li>
                  <li>{t('Tap "Install" — ready inside your apps drawer!', '"Install" दबाते ही फोन में ऐप डाउनलोड हो जाएगा!')}</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const dest = pendingNavHref || '/app';
                setShowGuide(false);
                setPendingNavHref(null);
                router.push(dest);
              }}
              className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2"
            >
              <span>{t('Continue to Instantatoz App', 'Instantatoz ऐप अभी खोलें')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error('usePwa must be used inside PwaProvider');
  }
  return ctx;
}
