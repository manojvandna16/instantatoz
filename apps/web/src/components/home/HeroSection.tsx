'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { ArrowRight, Shield, Clock, Star, Rocket, MapPin, Briefcase, Search } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';
import { InstallPwaButton } from '@/components/pwa/InstallPwaButton';

export function HeroSection() {
  const { t } = useLang();
  const { handleLetsStart, isMobile, isInstalled } = usePwa();

  return (
    <section className="relative min-h-screen flex items-center overflow-hidden hero-bg pt-20 pb-14">
      {/* Background accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 -left-32 w-96 h-96 bg-blue-200/40 rounded-full animate-blob" />
        <div className="absolute top-1/3 -right-32 w-96 h-96 bg-sky-200/40 rounded-full animate-blob animation-delay-2000" />
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-emerald-200/30 rounded-full animate-blob animation-delay-4000" />

        <div
          className="absolute inset-0 opacity-[0.015]"
          style={{
            backgroundImage: 'radial-gradient(circle, #1e40af 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 w-full">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Unified App Intro + Single "Let's Start" Button */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-100 rounded-full mb-5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 badge-live" />
              <span className="text-xs sm:text-sm font-medium text-blue-700">
                {t('One Unified App · Customers & Workers', 'एक ही ऐप · ग्राहक और कामगार दोनों के लिए')}
              </span>
            </div>

            <h1 className="font-jakarta text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 leading-[1.1] mb-5">
              {t('Get Help Nearby, ', 'काम करवाएँ या कमाएँ, ')}
              <span className="text-gradient">
                {t('All in One App.', 'सब एक ही ऐप में।')}
              </span>
            </h1>

            <p className="text-base sm:text-lg text-gray-600 mb-6 leading-relaxed max-w-xl">
              {t(
                'Need a Pandit, Electrician, Plumber, Cleaner or Helper? Book verified local workers within 1 km in seconds — or switch to Worker Mode anytime to accept nearby jobs and earn hourly.',
                'पंडित जी, इलेक्ट्रीशियन, प्लंबर, सफाई या निर्माण सहायता — सिर्फ़ 1 km के अंदर सत्यापित कामगार तुरंत बुक करें, या इसी एक ऐप में Worker बनकर पास के काम से कमाई करें।'
              )}
            </p>

            {/* Primary Unified CTA: Let's Start (Downloads PWA on mobile + opens /app) */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => handleLetsStart('/app')}
                className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 text-white rounded-2xl font-bold text-base sm:text-lg shadow-xl shadow-blue-200/80 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <Rocket className="w-5 h-5" />
                <span>{t("Let's Start", "चलिए शुरू करें (Let's Start)")}</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <InstallPwaButton
                variant="outline"
                className="py-3.5 px-5 text-sm sm:text-base rounded-2xl"
                label={t('Download WebApp', 'वेब ऐप डाउनलोड करें')}
              />
            </div>

            <p className="flex items-center gap-2 text-xs sm:text-sm text-gray-500 mt-3.5">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {isInstalled
                  ? t('InstantAtoz WebApp is installed — tap Let\'s Start to open.', 'InstantAtoz WebApp फोन में इंस्टॉल है — खोलने के लिए Let\'s Start दबाएँ।')
                  : isMobile
                    ? t('On mobile: tapping Let\'s Start installs the WebApp & launches you straight in!', 'मोबाइल पर Let\'s Start दबाते ही WebApp फोन में डाउनलोड/सेव होकर सीधे खुल जाएगा!')
                    : t('One Google login lets you book workers OR accept nearby jobs inside /app.', 'एक ही Google लॉगिन से आप काम बुक भी कर सकते हैं और Worker बनकर काम कर भी सकते हैं।')}
              </span>
            </p>

            {/* Trust signals */}
            <div className="flex flex-wrap gap-5 mt-7">
              {[
                { icon: Shield, text: t('Start & End OTP Safety', 'Start और End OTP सुरक्षा') },
                { icon: Clock, text: t('1 km Live GPS Matching', '1 km लाइव GPS मैचिंग') },
                { icon: Star, text: t('Transparent Hourly Rates', 'घंटे के साफ और पारदर्शी रेट') },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 font-medium">
                  <Icon className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right: Visual Showcase Cards with Images for BOTH Customer & Worker in the Same App */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: 'easeOut' }}
            className="lg:col-span-6 grid sm:grid-cols-2 gap-4"
          >
            {/* Card 1: Customer Experience Visual */}
            <Link
              href="/app?mode=customer"
              className="group bg-white rounded-3xl border border-blue-100 shadow-lg shadow-blue-100/50 overflow-hidden hover:border-blue-300 hover:-translate-y-1 transition-all flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-sky-50 overflow-hidden relative">
                <img
                  src="/images/customer-showcase.jpg"
                  alt="Customer booking local verified worker on InstantAtoz"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-700 text-white text-[11px] font-bold shadow-sm">
                  <Search className="w-3 h-3" />
                  {t('For Customers', 'ग्राहकों के लिए')}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="font-jakarta font-bold text-gray-900 text-base">
                    {t('Book Nearby Help Instantly', 'तुरंत या कल के लिए बुक करें')}
                  </h2>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    {t(
                      'Live 1 km worker map, Instant/Schedule booking, safe Razorpay payment & OTP-verified work start.',
                      '1 km लाइव मैप, तुरंत या तय समय की बुकिंग, सुरक्षित पेमेंट व Start/End OTP प्रोटेक्शन।'
                    )}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  {t('Explore Customer Mode →', 'Customer मोड देखें →')}
                </span>
              </div>
            </Link>

            {/* Card 2: Worker Experience Visual */}
            <Link
              href="/app?mode=worker"
              className="group bg-white rounded-3xl border border-emerald-100 shadow-lg shadow-emerald-100/40 overflow-hidden hover:border-emerald-300 hover:-translate-y-1 transition-all flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-emerald-50 overflow-hidden relative">
                <img
                  src="/images/worker-showcase.jpg"
                  alt="Worker accepting nearby jobs and earning via InstantAtoz"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold shadow-sm">
                  <Briefcase className="w-3 h-3" />
                  {t('For Workers', 'कामगारों के लिए')}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="font-jakarta font-bold text-gray-900 text-base">
                    {t('Get Local Jobs & Earn', 'नज़दीकी काम पाएँ व कमाएँ')}
                  </h2>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    {t(
                      'Go Online anytime, receive nearby 1 km alerts, navigate with Google Maps & withdraw directly.',
                      'जब चाहें Online हों, पास के अलर्ट पाएँ, Google Maps से पहुँचें और सीधे वॉलेट से पैसे निकालें।'
                    )}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  {t('Explore Worker Mode →', 'Worker मोड देखें →')}
                </span>
              </div>
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
