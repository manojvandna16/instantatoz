'use client';

import { createContext, useContext, useEffect, useState } from 'react';

export type AppLang = 'en' | 'hi';

interface LanguageContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: (en: string, hi: string) => string;
}

const STORAGE_KEY = 'instantatoz_lang';

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'hi',
  setLang: () => {},
  toggleLang: () => {},
  t: (_en, hi) => hi,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>('hi');

  useEffect(() => {
    let resolved: AppLang = 'hi';
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'hi' || saved === 'en') {
        resolved = saved;
        setLangState(saved);
      }
    } catch {
      // ignore storage access issues
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = resolved;
    }
  }, []);

  const setLang = (next: AppLang) => {
    setLangState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleLang = () => setLang(lang === 'en' ? 'hi' : 'en');
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLang = () => useContext(LanguageContext);

export function LangSwitchPill({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLang();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className="inline-flex items-center rounded-full bg-gray-100 border border-gray-200 p-0.5 text-xs font-semibold shrink-0"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-full transition-colors ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1'
        } ${lang === 'en' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('hi')}
        className={`rounded-full transition-colors ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1'
        } ${lang === 'hi' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
      >
        हिंदी
      </button>
    </div>
  );
}
