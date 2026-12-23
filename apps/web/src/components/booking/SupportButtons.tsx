'use client';

import { Phone, MessageCircle, Headphones } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { siteConfig, getSupportPhoneHref, getWhatsAppHelpHref } from '@/config/site';

interface SupportButtonsProps {
  jobId?: string;
  variant?: 'buttons' | 'compact';
  className?: string;
}

export function SupportButtons({
  jobId,
  variant = 'buttons',
  className = '',
}: SupportButtonsProps) {
  const { t } = useLang();
  const phoneHref = getSupportPhoneHref();
  const waMsg = jobId
    ? `Hello Instantatoz Support, I need help with Booking / Job ID: ${jobId}`
    : 'Hello Instantatoz Support, I need help with booking on Instantatoz.';
  const waHref = getWhatsAppHelpHref(waMsg);

  if (variant === 'compact') {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${className}`}>
        <span className="text-emerald-900 font-medium flex items-center gap-1">
          <Headphones className="w-3.5 h-3.5 text-[#10B981]" />
          {t('Need payment or booking help?', 'पेमेंट या बुकिंग में मदद चाहिए?')}
        </span>
        <div className="flex items-center gap-2.5 font-semibold">
          <a href={phoneHref} className="text-blue-700 hover:underline inline-flex items-center gap-1">
            <Phone className="w-3 h-3" />
            {t('Call', 'कॉल')}
          </a>
          <span className="text-gray-300">·</span>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 hover:underline inline-flex items-center gap-1"
          >
            <MessageCircle className="w-3 h-3" />
            WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-2xl border border-gray-200 p-4 space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Headphones className="w-4 h-4 text-blue-600" />
          <p className="text-xs font-bold text-gray-900">
            {t('Need Help with This Booking?', 'इस बुकिंग में सहायता चाहिए?')}
          </p>
        </div>
        <span className="text-[11px] text-gray-500">{siteConfig.contact.phone}</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <a
          href={phoneHref}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold transition-colors"
        >
          <Phone className="w-3.5 h-3.5" />
          {t('Call Support', 'कॉल सहायता')}
        </a>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold transition-colors"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          {t('WhatsApp Help', 'WhatsApp मदद')}
        </a>
      </div>
    </div>
  );
}
