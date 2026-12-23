'use client';

import Link from 'next/link';
import { CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';

export function BecomeAWorkerClient() {
  const { t } = useLang();

  return (
    <div className="pt-20 pb-28">
      {/* Hero */}
      <div className="bg-gradient-to-br from-emerald-50 to-teal-50 py-14 mb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block px-4 py-1.5 bg-emerald-100 text-emerald-700 text-sm font-semibold rounded-full mb-4">
            {t('For Workers', 'कामगारों के लिए')}
          </span>
          <h1 className="font-jakarta text-3xl sm:text-5xl font-bold text-gray-900 mb-4">
            {t('Flexible Work. On Your Terms.', 'अपने समय पर काम करें और कमाएँ।')}
          </h1>
          <p className="text-gray-600 text-base sm:text-lg max-w-2xl mx-auto mb-8">
            {t(
              'Join Instantatoz to find short-term and hourly work opportunities in your District & Block. Register with Google, get verified, go Online, and start earning.',
              'अपने ज़िले व ब्लॉक में काम पाने के लिए Instantatoz से जुड़ें। Google से लॉगिन कर रजिस्टर करें, सत्यापन के बाद Online हों और काम शुरू करें।'
            )}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/become-a-worker/register"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-base shadow-md transition-colors"
            >
              {t('Register as Worker Now', 'अभी Worker रजिस्टर करें')}
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/become-a-worker/dashboard"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-white hover:bg-gray-50 text-emerald-700 border-2 border-emerald-200 rounded-xl font-semibold text-base transition-colors"
            >
              {t('Already Verified? Open Dashboard', 'पहले से Verified? डैशबोर्ड खोलें')}
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Who can join */}
        <div className="mb-14">
          <div className="text-center mb-10">
            <h2 className="font-jakarta text-3xl font-bold text-gray-900 mb-3">
              {t('Who Can Join as a Worker?', 'Worker कौन बन सकता है?')}
            </h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              {t(
                'Instantatoz welcomes workers from a variety of skills and backgrounds.',
                'किसी भी हुनर या सेवा से जुड़े मेहनती व्यक्ति Instantatoz से जुड़ सकते हैं।'
              )}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                title: t('Local Residents Priority', 'स्थानीय लोगों को प्रथम वरीयता'),
                desc: t(
                  'First priority in verification and local onboarding is given to local residents.',
                  'स्थानीय निवासियों को सत्यापन व पंजीकरण में सबसे पहले वरीयता दी जाती है।'
                ),
                icon: '🏆',
              },
              {
                title: t('Smartphone & App Knowledge', 'मोबाइल और ऐप चलाने का ज्ञान'),
                desc: t(
                  'Must know basic smartphone usage, Google Maps navigation, OTPs & Online/Offline toggle.',
                  'स्मार्टफ़ोन, Google Maps, OTP और Online/Offline बटन चलाने का बुनियादी ज्ञान आवश्यक है।'
                ),
                icon: '📱',
              },
              {
                title: t('Live Selfie Only Online', 'ऑनलाइन केवल लाइव सेल्फ़ी'),
                desc: t(
                  'No document upload needed on the form — only 1 clear live selfie is captured.',
                  'फॉर्म में कोई कागज़ अपलोड नहीं करना — केवल 1 लाइव सेल्फ़ी ली जाएगी।'
                ),
                icon: '🤳',
              },
              {
                title: t('In-Person Document Check', 'बुलावे पर मूल दस्तावेज़ जांच'),
                desc: t(
                  'We call/email/WhatsApp you with date, time & place — bring your category ID & proofs then.',
                  'Call, Email या WhatsApp से समय व स्थान बताया जाएगा — तब संबंधित दस्तावेज़ साथ लाएँ।'
                ),
                icon: '📄',
              },
              {
                title: t('Age & Relevant Skills', 'आयु (18+) और वास्तविक हुनर'),
                desc: t(
                  'Must be 18+ years old with genuine skills in the selected work categories.',
                  'न्यूनतम 18 वर्ष आयु और चुनी गई श्रेणी का वास्तविक अनुभव होना चाहिए।'
                ),
                icon: '🛠️',
              },
              {
                title: t('Google Login & Phone', 'Google लॉगिन और मोबाइल नंबर'),
                desc: t(
                  'Quick Google Sign-In + valid 10-digit Indian mobile number for verification & calls.',
                  'Google से आसान लॉगिन और सत्यापन व ग्राहक कॉल के लिए सही 10-अंकीय नंबर।'
                ),
                icon: '✅',
              },
            ].map((item) => (
              <div key={item.title} className="card-premium p-5">
                <div className="text-2xl mb-3">{item.icon}</div>
                <h3 className="font-jakarta font-bold text-gray-900 mb-1 text-sm">{item.title}</h3>
                <p className="text-gray-500 text-xs leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Registration steps */}
        <div className="mb-14 bg-gray-50 rounded-3xl p-8 md:p-12">
          <div className="text-center mb-8">
            <h2 className="font-jakarta text-3xl font-bold text-gray-900 mb-2">
              {t('How Registration Works', 'रजिस्ट्रेशन कैसे करें')}
            </h2>
          </div>
          <div className="grid md:grid-cols-2 gap-4 max-w-3xl mx-auto">
            {[
              t('Sign in cleanly with your Google account', 'Google अकाउंट से 1-क्लिक लॉगिन करें'),
              t('Enter your name, mobile number, District & Block (Local residents prioritized)', 'नाम, मोबाइल नंबर, ज़िला और ब्लॉक चुनें (स्थानीय लोगों को प्रथम वरीयता)'),
              t('Select your work categories & capture 1 live Selfie (no document uploads online)', 'अपनी काम की श्रेणियाँ चुनें और केवल 1 लाइव सेल्फ़ी लें'),
              t('Receive Call / Email / WhatsApp invite with Time & Place for document check', 'सत्यापन हेतु Call / Email / WhatsApp पर समय व स्थान बताया जाएगा — तब दस्तावेज़ साथ लाएँ'),
              t('Go Online on Worker Dashboard anytime after Admin approval', 'Admin स्वीकृति के बाद कभी भी Worker डैशबोर्ड पर Online हों'),
              t('Accept nearby jobs & start work with Customer OTP', 'काम स्वीकारें और Customer OTP से काम शुरू करें'),
              t('Verify End OTP and withdraw earnings', 'End OTP डालकर काम पूरा करें और कमाई निकालें'),
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-3 text-sm text-gray-700">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {step}
              </div>
            ))}
          </div>
          <div className="text-center mt-8">
            <Link
              href="/become-a-worker/register"
              className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm"
            >
              {t('Open Registration Form', 'रजिस्ट्रेशन फॉर्म खोलें')}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Important disclaimers */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 mb-10">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-800 mb-2">
                {t('Important Information for Workers', 'कामगारों के लिए ज़रूरी जानकारी')}
              </p>
              <ul className="space-y-1 text-amber-700 text-sm">
                <li>• {t('Instantatoz is an independent workforce marketplace connecting customers and workers.', 'Instantatoz ग्राहकों और स्वतंत्र कामगारों को जोड़ने वाला प्लेटफॉर्म है।')}</li>
                <li>• {t('Platform commission is deducted per completed booking and shown transparently.', 'कमीशन केवल पूरा हुए काम पर काटा जाता है और वॉलेट में साफ दिखता है।')}</li>
                <li>• {t('Keep your phone number updated in Profile so customers can coordinate smoothly.', 'अपनी प्रोफ़ाइल में मोबाइल नंबर सही रखें ताकि ग्राहक आसानी से कॉल कर सकें।')}</li>
              </ul>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center text-sm text-gray-500">
          <p className="mb-3">
            <CheckCircle2 className="w-4 h-4 inline text-emerald-600 mr-1" />
            {t('Review', 'पंजीकरण से पहले पढ़ें:')}{' '}
            <Link href="/worker-terms" className="text-blue-600 hover:underline">Worker Terms</Link>{' '}
            &amp;{' '}
            <Link href="/worker-requirements" className="text-blue-600 hover:underline">Worker Requirements</Link>
          </p>
          <p className="text-xs text-gray-400">
            Support: <a href="mailto:support@instantatoz.online" className="text-blue-600 hover:underline">support@instantatoz.online</a>
          </p>
        </div>
      </div>
    </div>
  );
}
