'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { CheckCircle2, Briefcase, ArrowRight } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';

export function ForWorkersSection() {
  const { t } = useLang();

  const workerFeatures = [
    t('Register quickly with Google Sign-In', 'Google लॉगिन से कुछ ही मिनटों में रजिस्टर करें'),
    t('Choose your District, Block, category & skills', 'अपना ज़िला, ब्लॉक, श्रेणी और काम का अनुभव चुनें'),
    t('Admin verification badge for customer trust', 'वेरिफिकेशन के बाद ग्राहकों का भरोसा बढ़ता है'),
    t('Go Online whenever you want to accept jobs', 'जब चाहें Online होकर नजदीकी काम प्राप्त करें'),
    t('Enter Customer Start & End OTPs inside WebApp', 'वेब ऐप के अंदर ही ग्राहक का Start और End OTP डालें'),
    t('Transparent wallet earnings & UPI/Bank withdrawal', 'वॉलेट में कमाई देखें और ₹100+ होने पर पैसे निकालें'),
  ];

  const steps = [
    { emoji: '🔑', text: t('Google Sign-In', 'Google से लॉगिन') },
    { emoji: '🗂️', text: t('Pick Category & District/Block', 'श्रेणी व ज़िला/ब्लॉक चुनें') },
    { emoji: '✅', text: t('Get Verified by Admin', 'Admin वेरिफिकेशन पूरा करें') },
    { emoji: '🟢', text: t('Go Online on Dashboard', 'डैशबोर्ड पर Online हों') },
    { emoji: '🔔', text: t('Accept Nearby Jobs', 'पास के काम स्वीकार करें') },
    { emoji: '🔐', text: t('Verify Customer Start/End OTP', 'Start/End OTP से काम पूरा करें') },
    { emoji: '💰', text: t('Withdraw Earnings Easily', 'कमाई आसानी से निकालें') },
  ];

  return (
    <section className="section-padding bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: Copy */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 bg-emerald-50 text-emerald-700 text-sm font-semibold rounded-full mb-4">
              {t('For Workers', 'कामगारों के लिए')}
            </span>
            <h2 className="font-jakarta text-3xl sm:text-4xl font-bold text-gray-900 mb-4 leading-tight">
              {t('Flexible Work. On Your Terms.', 'अपने समय पर काम और कमाई।')}
            </h2>
            <p className="text-gray-500 text-lg mb-8 leading-relaxed">
              {t(
                'Join Instantatoz as a worker to find flexible short-term opportunities in your block and district. Go online directly from your mobile browser.',
                'अपने ब्लॉक और ज़िले में रोज़गार व छोटे काम पाने के लिए Worker के रूप में जुड़ें — सीधे मोबाइल ब्राउज़र से Online हों।'
              )}
            </p>

            <ul className="space-y-3 mb-8">
              {workerFeatures.map((feature) => (
                <li key={feature} className="flex items-start gap-3 text-gray-700 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/become-a-worker/register"
                className="inline-flex items-center justify-center px-6 py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition-colors"
              >
                {t('Register as Worker', 'Worker रजिस्ट्रेशन करें')}
              </Link>
              <Link
                href="/become-a-worker/dashboard"
                className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 bg-white text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
              >
                {t('Worker Dashboard', 'Worker डैशबोर्ड')}
              </Link>
            </div>
          </motion.div>

          {/* Right: Worker card */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-3xl p-8 border border-emerald-100">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center">
                    <Briefcase className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="font-jakarta font-bold text-gray-900">
                      {t('Instantatoz Worker Portal', 'Instantatoz Worker पोर्टल')}
                    </p>
                    <p className="text-xs text-gray-500">{t('For Service Providers', 'सेवा प्रदाताओं के लिए')}</p>
                  </div>
                </div>
                <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">
                  {t('LIVE NOW', 'अभी चालू है')}
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-emerald-200 bg-white mb-5 shadow-xs">
                <img
                  src="/images/worker-showcase.jpg"
                  alt="Worker Experience on InstantAtoz App"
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
                  href="/become-a-worker/register"
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold rounded-full transition-colors"
                >
                  {t('Start Registration Now', 'अभी रजिस्ट्रेशन शुरू करें')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
