'use client';

import { ShieldCheck, Lock, RotateCcw } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { SupportButtons } from './SupportButtons';

export function SafePaymentLockCard({ className = '' }: { className?: string }) {
  const { t } = useLang();

  return (
    <div
      className={`rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4 space-y-2.5 ${className}`}
    >
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-[#10B981] text-white flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-emerald-950">
          {t('Safe Payment Lock · 100% Secure Escrow', 'सुरक्षित पेमेंट लॉक · 100% पैसा सुरक्षित')}
        </p>
      </div>

      <ul className="space-y-1.5 text-xs text-emerald-900 leading-relaxed">
        <li className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
          <span>
            {t(
              'Your payment is held safely by Instantatoz and released to the worker only after you share the End Work OTP upon job completion.',
              'आपका भुगतान Instantatoz के पास सुरक्षित रहता है और काम पूरा होने पर आपके द्वारा End Work OTP देने के बाद ही कामगार को मिलता है।'
            )}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <RotateCcw className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
          <span>
            {t(
              '100% automatic refund if no worker is assigned or if cancelled before Start Work OTP.',
              'यदि कोई कामगार नहीं मिलता या आप Start Work OTP से पहले बुकिंग रद्द करते हैं, तो 100% ऑटोमैटिक रिफंड मिलेगा।'
            )}
          </span>
        </li>
      </ul>

      <div className="pt-2 border-t border-[#10B981]/25">
        <SupportButtons variant="compact" />
      </div>
    </div>
  );
}
