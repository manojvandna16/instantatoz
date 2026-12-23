'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang, LangSwitchPill } from '@/components/providers/LanguageProvider';
import { signInWithGoogle } from '@/lib/auth';
import { Loader2, AlertCircle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { siteConfig } from '@/config/site';

const CURRENT_TERMS_VERSION = '2026-08-01';
const CURRENT_PRIVACY_VERSION = '2026-08-01';

function GoogleLogo() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || '/app';
  const { user, loading } = useAuth();
  const { t } = useLang();

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [privacyAccepted, setPrivacyAccepted] = useState(true);

  useEffect(() => {
    if (!loading && user) {
      router.replace(redirect);
    }
  }, [user, loading, router, redirect]);

  const handleGoogleSignIn = async () => {
    if (!termsAccepted || !privacyAccepted) {
      setError(
        t(
          'Please accept the Terms & Conditions and Privacy Policy to continue.',
          'आगे बढ़ने के लिए Terms & Conditions और Privacy Policy को स्वीकार करें।'
        )
      );
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      try {
        sessionStorage.setItem(
          'pendingConsent',
          JSON.stringify({
            termsVersion: CURRENT_TERMS_VERSION,
            privacyVersion: CURRENT_PRIVACY_VERSION,
          })
        );
      } catch {
        // ignore storage errors
      }

      await signInWithGoogle();
    } catch (err: any) {
      console.error('Google Sign-In error:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(
          t(
            'Sign-in window was closed. Tap "Continue with Google" to try again.',
            'Google लॉगिन विंडो बंद हो गई। फिर से कोशिश करने के लिए बटन दबाएँ।'
          )
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          t(
            'Website domain is not authorized in Firebase Authentication yet. Admin must add instantatoz.online and www.instantatoz.online under Firebase Console → Authentication → Settings → Authorized domains.',
            'यह वेबसाइट डोमेन अभी Firebase Authentication में जुड़ा नहीं है। Admin को Firebase Console → Authentication → Settings → Authorized domains में instantatoz.online और www.instantatoz.online जोड़ना होगा।'
          )
        );
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          t(
            'Google Sign-In provider is not enabled yet in Firebase Authentication → Sign-in method.',
            'Firebase Authentication → Sign-in method में Google लॉगिन अभी Enable नहीं है।'
          )
        );
      } else {
        setError(err?.message || t('Google Sign-In failed. Please try again.', 'Google से लॉगिन नहीं हो पाया। कृपया दोबारा प्रयास करें।'));
      }
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] flex items-center justify-center bg-gradient-to-b from-blue-50/60 to-white px-4 pt-20 pb-24">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-blue-100/60 border border-gray-100 overflow-hidden">
        <div className="p-7 sm:p-9">
          <div className="flex justify-end mb-3">
            <LangSwitchPill compact />
          </div>

          <div className="text-center mb-6">
            <img
              src="/brand/logo.png"
              alt="InstantAtoz"
              className="h-12 w-auto mx-auto mb-4 object-contain"
            />
            <h1 className="text-2xl font-bold text-gray-900 font-plus-jakarta">
              {t(`Welcome to ${siteConfig.name}`, `${siteConfig.name} में आपका स्वागत है`)}
            </h1>
            <p className="text-sm text-gray-500 mt-1.5">
              {t(
                'One-tap secure login with Google — fast, free & no SMS wait',
                'Google से 1-क्लिक सुरक्षित लॉगिन — बिल्कुल फ्री, बिना SMS OTP इंतज़ार के'
              )}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-red-50 text-red-700 rounded-xl text-xs sm:text-sm flex items-start gap-2.5 border border-red-100">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-4 mb-6 space-y-2 text-xs text-blue-900">
            <div className="flex items-center gap-2 font-semibold text-blue-800">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              {t('One Account for Everything', 'एक अकाउंट से सब कुछ करें')}
            </div>
            <p className="text-blue-800/80 leading-relaxed">
              {t(
                'Book verified local workers, track live Start/End OTPs, or apply to become a worker using your Google account.',
                'अपने Google अकाउंट से कामगार बुक करें, लाइव Start/End OTP देखें या Worker बनने के लिए आवेदन करें।'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting || !termsAccepted || !privacyAccepted}
            className="w-full flex items-center justify-center gap-3 py-3.5 px-5 bg-white hover:bg-gray-50 active:scale-[0.99] text-gray-800 font-semibold rounded-2xl border-2 border-gray-200 hover:border-blue-300 shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>{t('Signing in...', 'लॉगिन हो रहा है...')}</span>
              </>
            ) : (
              <>
                <GoogleLogo />
                <span>{t('Continue with Google', 'Google से आगे बढ़ें')}</span>
              </>
            )}
          </button>

          <div className="space-y-3 mt-6 pt-5 border-t border-gray-100">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 shrink-0 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-xs text-gray-600 leading-relaxed">
                {t('I agree to the', 'मैं सहमत हूँ:')}{' '}
                <a href="/terms-and-conditions" target="_blank" className="text-blue-600 hover:underline font-medium">
                  Terms &amp; Conditions
                </a>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 shrink-0 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-xs text-gray-600 leading-relaxed">
                {t('I agree to the', 'मैं सहमत हूँ:')}{' '}
                <a href="/privacy-policy" target="_blank" className="text-blue-600 hover:underline font-medium">
                  Privacy Policy
                </a>
              </span>
            </label>
          </div>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {t('Secured by Google & Firebase Authentication', 'Google और Firebase द्वारा सुरक्षित')}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
