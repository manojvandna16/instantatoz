'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Smartphone, CheckCircle2, ArrowRight, Bell, Rocket } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';
import { InstallPwaButton } from '@/components/pwa/InstallPwaButton';

export function MobileAppsSection() {
  const { t } = useLang();
  const { handleLetsStart } = usePwa();

  return (
    <section className="section-padding bg-gradient-to-br from-gray-950 to-blue-950 text-white" id="download-app">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-14 items-center">
          {/* Left: PWA Live Explanation + Install Button */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 bg-emerald-500/20 text-emerald-300 text-sm font-semibold rounded-full mb-5 border border-emerald-400/30">
              <CheckCircle2 className="w-4 h-4" />
              {t('Instant WebApp (PWA) — Live Today', 'Instant WebApp (PWA) — अभी लाइव है')}
            </span>
            <h2 className="font-jakarta text-3xl sm:text-4xl font-bold mb-4 leading-tight">
              {t('One WebApp for Both Customers & Workers.', 'ग्राहक और कामगार — दोनों के लिए एक ही WebApp।')}
            </h2>
            <p className="text-gray-300 text-base sm:text-lg mb-8 leading-relaxed">
              {t(
                'No Play Store download wait. Install Instantatoz straight onto your mobile home screen in 2 taps for instant job bookings, live OTPs, and notifications.',
                'Play Store के इंतज़ार की ज़रूरत नहीं। सीधे मोबाइल ब्राउज़र से 2 टैप में Instantatoz ऐप फोन पर इंस्टॉल करें और बुकिंग व लाइव अलर्ट चलाएँ।'
              )}
            </p>

            <div className="grid sm:grid-cols-2 gap-4 mb-8">
              <Link
                href="/app?mode=customer"
                className="bg-white/10 hover:bg-white/15 rounded-2xl p-5 border border-white/15 transition-colors block"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center mb-3">
                  <Smartphone className="w-5 h-5 text-white" />
                </div>
                <h3 className="font-jakarta font-bold text-white mb-1">
                  {t('Customer WebApp', 'ग्राहक WebApp')}
                </h3>
                <p className="text-gray-300 text-xs mb-3">
                  {t('Book workers · Track OTPs · Rate', 'कामगार बुक करें · लाइव OTP · रेटिंग')}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-300">
                  {t('Open Customer App', 'Customer ऐप खोलें')} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>

              <Link
                href="/app?mode=worker"
                className="bg-white/10 hover:bg-white/15 rounded-2xl p-5 border border-white/15 transition-colors block"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center mb-3">
                  <Bell className="w-5 h-5 text-white" />
                </div>
                <h3 className="font-jakarta font-bold text-white mb-1">
                  {t('Worker WebApp', 'Worker WebApp')}
                </h3>
                <p className="text-gray-300 text-xs mb-3">
                  {t('Go online · Accept jobs · Withdraw', 'Online हों · काम लें · पैसे निकालें')}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                  {t('Open Worker App', 'Worker ऐप खोलें')} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleLetsStart('/app')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-lg cursor-pointer transition-colors"
              >
                <Rocket className="w-4 h-4" />
                {t("Let's Start (One Unified App)", "Let's Start (एक ही ऐप खोलें)")}
              </button>
              <InstallPwaButton variant="outline" className="py-2.5 px-4 text-sm" />
              <Link
                href="/download-app"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold border border-white/20 transition-colors"
              >
                {t('View Install Steps', 'इंस्टॉल गाइड देखें')}
              </Link>
            </div>
          </motion.div>

          {/* Right: Clean Phone Card Preview */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="flex justify-center"
          >
            <div className="w-72 bg-gray-900 rounded-[2.5rem] border-4 border-gray-700 shadow-2xl overflow-hidden flex flex-col">
              <div className="bg-gray-950 px-6 pt-4 pb-2 flex items-center justify-between text-xs text-gray-400">
                <span>instantatoz.online</span>
                <span className="text-emerald-400 font-semibold">PWA LIVE</span>
              </div>
              <div className="bg-gradient-to-br from-blue-600 to-blue-800 px-5 py-4 text-white">
                <p className="text-xs text-blue-100">{t('Home Screen App', 'होम स्क्रीन ऐप')}</p>
                <p className="font-bold text-lg">Instantatoz</p>
              </div>
              <div className="p-4 space-y-3 text-gray-900 bg-gray-50">
                <div className="bg-white rounded-xl p-3 border border-gray-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold">{t('Book Worker', 'कामगार बुक करें')}</p>
                    <p className="text-[11px] text-gray-500">{t('District & Block Wise', 'ज़िला व ब्लॉक अनुसार')}</p>
                  </div>
                  <span className="text-blue-600 font-bold text-xs">→</span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-gray-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold">{t('Live Start/End OTP', 'लाइव Start/End OTP')}</p>
                    <p className="text-[11px] text-gray-500">{t('₹0 In-App OTP Verify', 'ऐप के अंदर ₹0 OTP')}</p>
                  </div>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-mono text-xs font-bold rounded">4821</span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-gray-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold">{t('Worker Dashboard', 'Worker डैशबोर्ड')}</p>
                    <p className="text-[11px] text-gray-500">{t('Go Online & Accept Jobs', 'Online हों व काम स्वीकारें')}</p>
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
