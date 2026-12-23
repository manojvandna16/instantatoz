'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { CheckCircle2, Smartphone, ArrowRight } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';

export function ForUsersSection() {
  const { t } = useLang();

  const userFeatures = [
    t('Post a job with district, block, category & hours', 'ज़िला, ब्लॉक, श्रेणी और घंटे चुनकर काम पोस्ट करें'),
    t('Nearby workers receive instant job notifications', 'आस-पास के कामगारों को तुरंत जॉब अलर्ट मिलता है'),
    t('Track worker arrival & status in real-time', 'कामगार की स्थिति रियल-टाइम में ट्रैक करें'),
    t('Verify worker with Start OTP before work begins', 'काम शुरू करने से पहले Start OTP से सत्यापन करें'),
    t('Server-tracked hourly work timer', 'सर्वर पर चलने वाला सटीक कार्य टाइमर'),
    t('Share End OTP when work completes safely', 'काम पूरा होने पर End OTP साझा करें'),
    t('Rate and review the worker transparently', 'काम पूरा होने पर रेटिंग और रिव्यू दें'),
    t('Full booking history & instant details', 'पूरी बुकिंग हिस्ट्री और विवरण देखें'),
  ];

  const steps = [
    { emoji: '🔑', text: t('1-Tap Google Sign-In', 'Google से 1-क्लिक लॉगिन') },
    { emoji: '📍', text: t('Select District & Block', 'ज़िला व ब्लॉक चुनें') },
    { emoji: '🔍', text: t('Pick Service Category & Rate', 'काम की श्रेणी व रेट चुनें') },
    { emoji: '💳', text: t('Pay Securely via Razorpay', 'Razorpay से सुरक्षित भुगतान') },
    { emoji: '🔐', text: t('Share Start OTP on Arrival', 'आने पर Start OTP साझा करें') },
    { emoji: '⏱️', text: t('Track Live Work Timer', 'लाइव कार्य टाइमर देखें') },
    { emoji: '⭐', text: t('End OTP & Rate Worker', 'End OTP और रेटिंग दें') },
  ];

  return (
    <section className="section-padding bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: Interactive WebApp Card */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="relative"
          >
            <div className="bg-gradient-to-br from-blue-50 to-sky-50 rounded-3xl p-8 border border-blue-100">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-700 flex items-center justify-center">
                    <Smartphone className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="font-jakarta font-bold text-gray-900">
                      {t('Instantatoz Customer App', 'Instantatoz ग्राहक वेब ऐप')}
                    </p>
                    <p className="text-xs text-gray-500">{t('For Customers', 'ग्राहकों के लिए')}</p>
                  </div>
                </div>
                <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">
                  {t('LIVE NOW', 'अभी चालू है')}
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-blue-200 bg-white mb-5 shadow-xs">
                <img
                  src="/images/customer-showcase.jpg"
                  alt="Customer Experience on InstantAtoz App"
                  className="w-full h-56 sm:h-64 object-cover"
                />
              </div>

              <div className="space-y-2.5">
                {steps.map((item) => (
                  <div key={item.emoji} className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm">
                    <span className="text-lg">{item.emoji}</span>
                    <span className="text-sm font-medium text-gray-700">{item.text}</span>
                  </div>
                ))}
              </div>

              <div className="mt-6 text-center">
                <Link
                  href="/post-job"
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold rounded-full transition-colors"
                >
                  {t('Book a Worker Now', 'अभी कामगार बुक करें')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>

          {/* Right: Copy */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 bg-blue-50 text-blue-700 text-sm font-semibold rounded-full mb-4">
              {t('For Customers', 'ग्राहकों के लिए')}
            </span>
            <h2 className="font-jakarta text-3xl sm:text-4xl font-bold text-gray-900 mb-4 leading-tight">
              {t('Find the Right Worker, Fast.', 'सही कामगार पाएं, तुरंत।')}
            </h2>
            <p className="text-gray-500 text-lg mb-8 leading-relaxed">
              {t(
                'Instantatoz connects you with nearby verified workers available for short-term and hourly tasks. Transparent hourly billing tracked by live OTPs.',
                'Instantatoz आपको आपके पास उपलब्ध सत्यापित कामगारों से जोड़ता है — घंटे के साफ रेट और OTP सत्यापन के साथ।'
              )}
            </p>

            <ul className="space-y-3 mb-8">
              {userFeatures.map((feature) => (
                <li key={feature} className="flex items-start gap-3 text-gray-700 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/post-job"
                className="inline-flex items-center justify-center px-6 py-3 bg-blue-700 text-white rounded-xl font-semibold hover:bg-blue-800 transition-colors"
              >
                {t('Post a Job Now', 'अभी जॉब पोस्ट करें')}
              </Link>
              <Link
                href="/find-a-worker"
                className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
              >
                {t('Browse Nearby Map', 'नज़दीकी मैप देखें')}
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
