'use client';

import Link from 'next/link';
import { Smartphone, CheckCircle2, ArrowRight, Globe, Share, Bell, ShieldCheck } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';
import { InstallPwaButton } from '@/components/pwa/InstallPwaButton';

export function DownloadAppClient() {
  const { t } = useLang();
  const { handleLetsStart } = usePwa();

  return (
    <div className="pt-20 pb-28">
      <div className="bg-gradient-to-br from-gray-950 to-blue-950 py-14 sm:py-20 mb-12 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 bg-emerald-500/20 text-emerald-300 text-xs sm:text-sm font-semibold rounded-full border border-emerald-400/30">
            <CheckCircle2 className="w-4 h-4" />
            {t('Instant WebApp (PWA) — Available Now', 'Instant WebApp (PWA) — अभी उपलब्ध है')}
          </span>
          <h1 className="font-jakarta text-3xl sm:text-5xl font-bold">
            {t('Install Instantatoz on Your Phone', 'अपने फोन में Instantatoz ऐप इंस्टॉल करें')}
          </h1>
          <p className="text-gray-300 text-base sm:text-lg max-w-2xl mx-auto">
            {t(
              'No Play Store delay or big downloads. Install www.instantatoz.online straight to your Home Screen as an app for both Customers and Workers.',
              'Play Store की किसी देरी के बिना www.instantatoz.online को सीधे अपने फोन की Home Screen पर ऐप के रूप में इंस्टॉल करें — ग्राहक और Worker दोनों के लिए।'
            )}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleLetsStart('/app')}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg transition-colors cursor-pointer"
            >
              {t("Let's Start · Open Unified WebApp", "Let's Start · एक ही ऐप खोलें")}
              <ArrowRight className="w-4 h-4" />
            </button>
            <InstallPwaButton variant="outline" />
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* How to Install Guide Cards */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-lg text-gray-900">
                  {t('Android Phone (Chrome)', 'Android फोन (Chrome ब्राउज़र)')}
                </h2>
                <p className="text-xs text-gray-500">{t('Installs in 5 seconds', '5 सेकंड में इंस्टॉल हो जाता है')}</p>
              </div>
            </div>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-700">
              <li>{t('Open www.instantatoz.online in Google Chrome.', 'Google Chrome में www.instantatoz.online खोलें।')}</li>
              <li>{t('Tap the "Install App (PWA)" button above or Chrome Menu (⋮).', 'ऊपर "ऐप इंस्टॉल करें (PWA)" बटन दबाएँ या Chrome में 3-डॉट मेनू (⋮) खोलें।')}</li>
              <li>{t('Tap "Install app" or "Add to Home screen".', '"Install app" या "Add to Home screen" चुनें।')}</li>
              <li>{t('Instantatoz icon will appear alongside your phone apps!', 'आपके फोन के बाकी ऐप्स के साथ Instantatoz आइकन जुड़ जाएगा!')}</li>
            </ol>
          </div>

          <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
                <Share className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-lg text-gray-900">
                  {t('iPhone / iPad (Safari)', 'iPhone / iPad (Safari ब्राउज़र)')}
                </h2>
                <p className="text-xs text-gray-500">{t('No App Store required', 'App Store की ज़रूरत नहीं')}</p>
              </div>
            </div>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-700">
              <li>{t('Open www.instantatoz.online in Safari browser.', 'Safari ब्राउज़र में www.instantatoz.online खोलें।')}</li>
              <li>{t('Tap the Share (↑) button at the bottom bar.', 'नीचे दिख रहे Share (↑) आइकन पर टैप करें।')}</li>
              <li>{t('Select "Add to Home Screen" and confirm "Add".', '"Add to Home Screen" चुनें और "Add" दबाएँ।')}</li>
            </ol>
          </div>
        </div>

        {/* One App for Customer & Worker */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-blue-50/70 border border-blue-200 rounded-3xl p-6 sm:p-8 space-y-4">
            <h3 className="font-jakarta font-bold text-xl text-gray-900">
              {t('For Customers (Book Workers)', 'ग्राहकों के लिए (कामगार बुलाएँ)')}
            </h3>
            <ul className="space-y-2 text-sm text-gray-700">
              <li>• {t('Quick Google Sign-In', 'तुरंत Google से लॉगिन')}</li>
              <li>• {t('Book by District, Block & Category', 'ज़िले, ब्लॉक और श्रेणी के अनुसार बुकिंग')}</li>
              <li>• {t('In-App Start & End Work OTPs', 'ऐप में ही Start और End OTP')}</li>
              <li>• {t('Live booking tracker & rating', 'लाइव जॉब ट्रैकिंग और रेटिंग')}</li>
            </ul>
            <Link
              href="/app?mode=customer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-sm font-semibold"
            >
              {t('Open Customer WebApp', 'Customer ऐप खोलें')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-6 sm:p-8 space-y-4">
            <h3 className="font-jakarta font-bold text-xl text-gray-900">
              {t('For Workers (Work & Earn)', 'कामगारों के लिए (काम और कमाई)')}
            </h3>
            <ul className="space-y-2 text-sm text-gray-700">
              <li>• {t('Register as Worker in 2 minutes', '2 मिनट में Worker रजिस्ट्रेशन')}</li>
              <li>• {t('Go Online/Offline from mobile browser', 'मोबाइल ब्राउज़र से Online/Offline हों')}</li>
              <li>• {t('Accept jobs & verify Customer OTPs', 'जॉब स्वीकार कर ग्राहक के OTP सत्यापित करें')}</li>
              <li>• {t('Wallet & UPI/Bank withdrawals', 'कमाई वॉलेट और आसान निकासी')}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/become-a-worker/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold"
              >
                {t('Register Now', 'अभी रजिस्टर करें')} <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/app?mode=worker"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-emerald-200 text-emerald-700 rounded-xl text-sm font-semibold"
              >
                {t('Worker WebApp', 'Worker ऐप')}
              </Link>
            </div>
          </div>
        </div>

        {/* Notifications Info */}
        <div className="bg-gray-50 rounded-3xl border border-gray-200 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-gray-900 text-sm sm:text-base flex items-center gap-2">
                {t('Live Job & Admin Notifications', 'लाइव जॉब और एडमिन नोटिफिकेशन')}
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </h4>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                {t(
                  'Check booking alerts, worker updates & admin notices inside Notifications anytime.',
                  'बुकिंग, कामगार और एडमिन से जुड़े सारे अपडेट बेल आइकन (Notifications) में तुरंत मिलते हैं।'
                )}
              </p>
            </div>
          </div>
          <Link
            href="/notifications"
            className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl text-xs font-semibold text-gray-800 shrink-0"
          >
            {t('Open Notifications', 'नोटिफिकेशन खोलें')}
          </Link>
        </div>
      </div>
    </div>
  );
}
