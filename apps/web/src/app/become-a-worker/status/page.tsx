'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock, CheckCircle, XCircle, AlertTriangle, LogOut, ArrowRight } from 'lucide-react';
import { db } from '@/lib/firebase';
import { signOut } from '@/lib/auth';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { doc, getDoc } from 'firebase/firestore';

export default function WorkerStatusPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t } = useLang();
  const [loading, setLoading] = useState(true);
  const [workerData, setWorkerData] = useState<any>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login?redirect=/become-a-worker/status');
      return;
    }

    async function fetchStatus() {
      try {
        const workerDoc = await getDoc(doc(db, 'workers', user!.uid));
        if (workerDoc.exists()) {
          setWorkerData(workerDoc.data());
        } else {
          router.push('/become-a-worker/register');
        }
      } catch (err) {
        console.error('Error fetching worker status:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchStatus();
  }, [user, authLoading, router]);

  const handleLogout = async () => {
    await signOut();
    router.push('/');
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-pulse flex flex-col items-center">
          <div className="w-12 h-12 bg-gray-200 rounded-full mb-4" />
          <div className="h-4 bg-gray-200 rounded w-32" />
        </div>
      </div>
    );
  }

  const rawStatus = workerData?.verificationStatus || 'PENDING';
  const status = rawStatus === 'APPROVED' || rawStatus === 'VERIFIED' ? 'ACTIVE' : rawStatus;

  return (
    <div className="min-h-screen bg-gray-50 pt-24 pb-28 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden text-center p-7 sm:p-8">
        {workerData?.workerNumber && (
          <p className="text-xs font-mono text-gray-400 mb-4">{workerData.workerNumber}</p>
        )}

        {status === 'PENDING' && (
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mb-5">
              <Clock className="w-10 h-10 text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              {t('Application Pending', 'आवेदन सत्यापन के लिए लंबित है')}
            </h1>
            <p className="text-gray-600 text-sm mb-5">
              {t(
                'Your application and live selfie have been received. You will be invited via Call, Email, or WhatsApp with the verification date, time & location (local residents receive first priority).',
                'आपका आवेदन और लाइव सेल्फ़ी प्राप्त हो गई है। हमारी टीम द्वारा Call, Email या WhatsApp पर सत्यापन का समय व स्थान बताया जाएगा (स्थानीय लोगों को प्रथम वरीयता दी जाएगी)।'
              )}
            </p>
            <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl w-full text-left text-sm text-gray-800 mb-6">
              <p className="font-semibold text-amber-950 mb-2">
                {t('Documents to Bring When Invited:', 'बुलाए जाने पर साथ लाने वाले दस्तावेज़:')}
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-gray-700">
                <li>
                  {t(
                    'Since no documents are uploaded online, bring original + photocopy of Govt Photo ID (Masked Aadhaar / PAN / Voter ID / Driving Licence), Bank Passbook/UPI & 1 passport photo.',
                    'चूँकि ऑनलाइन दस्तावेज़ अपलोड नहीं हुए हैं, इसलिए सत्यापन के समय अपना सरकारी पहचान पत्र (Masked आधार/पैन/वोटर ID/DL), बैंक/UPI विवरण और 1 फोटो साथ लेकर आएँ।'
                  )}
                </li>
                <li>
                  {t(
                    'Bring category-specific documents (e.g. Driving Licence for Delivery/Transport, Trade/ITI/Education certificate, Police Verification for Domestic Work).',
                    'अपनी चुनी गई श्रेणी से जुड़े दस्तावेज़ (जैसे डिलीवरी के लिए ड्राइविंग लाइसेंस, शिक्षा/कंप्यूटर प्रमाणपत्र, घरेलू काम हेतु पुलिस सत्यापन) भी साथ लाएँ।'
                  )}
                </li>
                <li>
                  {t(
                    'Once verified in person, open Worker Dashboard to go Online.',
                    'सत्यापन पूरा होते ही Worker Dashboard से Online हो जाएँ।'
                  )}
                </li>
              </ul>
            </div>
          </div>
        )}

        {(status === 'MORE_INFO_REQUIRED' || status === 'NEEDS_MORE_INFO') && (
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mb-5">
              <AlertTriangle className="w-10 h-10 text-orange-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              {t('More Details Required', 'अतिरिक्त जानकारी आवश्यक है')}
            </h1>
            <p className="text-gray-600 text-sm mb-4">
              {workerData?.verificationNotes ||
                workerData?.rejectionReason ||
                t(
                  'Please contact support@instantatoz.online or check your profile contact number so Admin can complete your verification.',
                  'कृपया अपनी प्रोफ़ाइल में मोबाइल नंबर सही रखें या support@instantatoz.online पर संपर्क करें।'
                )}
            </p>
          </div>
        )}

        {status === 'ACTIVE' && (
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-5">
              <CheckCircle className="w-10 h-10 text-green-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              {t('Account Active', 'अकाउंट सक्रिय है!')}
            </h1>
            <p className="text-gray-600 text-sm mb-6">
              {t(
                'Your profile is verified and active! Go online in the dashboard to accept nearby jobs.',
                'आपकी प्रोफ़ाइल सत्यापित है! अब डैशबोर्ड पर Online होकर काम स्वीकार करें।'
              )}
            </p>
            <Link
              href="/become-a-worker/dashboard"
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {t('Open Worker Dashboard', 'Worker डैशबोर्ड खोलें')}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {(status === 'REJECTED' || status === 'SUSPENDED') && (
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-5">
              <XCircle className="w-10 h-10 text-red-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              {status === 'SUSPENDED'
                ? t('Account Suspended', 'अकाउंट निलंबित है')
                : t('Application Not Approved', 'आवेदन स्वीकृत नहीं हुआ')}
            </h1>
            <p className="text-gray-600 text-sm mb-6">
              {workerData?.rejectionReason ||
                workerData?.verificationNotes ||
                t(
                  'Please contact support@instantatoz.online for more information.',
                  'अधिक जानकारी के लिए support@instantatoz.online पर संपर्क करें।'
                )}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <Link
            href="/profile"
            className="w-full py-2.5 px-4 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-semibold text-gray-800"
          >
            {t('Go to Profile', 'प्रोफ़ाइल पर जाएँ')}
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center justify-center w-full py-2.5 px-4 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
          >
            <LogOut className="w-4 h-4 mr-2" />
            {t('Log Out', 'लॉग आउट')}
          </button>
        </div>
      </div>
    </div>
  );
}
