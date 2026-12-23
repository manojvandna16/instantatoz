'use client';

import { Download, CheckCircle2 } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';

export function InstallPwaButton({
  className = '',
  variant = 'primary',
  label,
}: {
  className?: string;
  variant?: 'primary' | 'outline' | 'dark';
  label?: string;
}) {
  const { t } = useLang();
  const { isInstalled, triggerInstall } = usePwa();

  if (isInstalled) {
    return (
      <span
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm font-semibold ${className}`}
      >
        <CheckCircle2 className="w-4 h-4" />
        {t('WebApp Installed', 'WebApp इंस्टॉल हो चुका है')}
      </span>
    );
  }

  const baseStyles =
    variant === 'dark'
      ? 'bg-slate-900 hover:bg-black text-white shadow-md'
      : variant === 'outline'
        ? 'bg-white hover:bg-blue-50 text-blue-700 border-2 border-blue-200'
        : 'bg-blue-700 hover:bg-blue-800 text-white shadow-lg shadow-blue-200';

  return (
    <button
      type="button"
      onClick={() => triggerInstall()}
      className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all cursor-pointer ${baseStyles} ${className}`}
    >
      <Download className="w-4 h-4" />
      <span>{label || t('Install App (PWA)', 'ऐप इंस्टॉल करें (PWA)')}</span>
    </button>
  );
}
