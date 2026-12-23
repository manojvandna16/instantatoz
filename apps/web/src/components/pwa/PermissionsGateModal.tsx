'use client';

import { useCallback, useEffect, useState } from 'react';
import { MapPin, Camera, Bell, CheckCircle2, AlertTriangle, RefreshCw, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { enableWebPushForUser, registerPwaServiceWorker, syncWebPushIfGranted } from '@/lib/web-push';

type PermState = 'checking' | 'prompt' | 'granted' | 'denied' | 'unavailable';

const CAM_SAVED_KEY = 'instantatoz_cam_perm_granted';
const GATED_DISMISSED_OK_KEY = 'instantatoz_perms_all_verified';

export function PermissionsGateModal() {
  const { user } = useAuth();
  const { t } = useLang();

  const [locState, setLocState] = useState<PermState>('checking');
  const [camState, setCamState] = useState<PermState>('checking');
  const [notifState, setNotifState] = useState<PermState>('checking');
  const [verifiedDone, setVerifiedDone] = useState<boolean>(true);
  const [busyPerm, setBusyPerm] = useState<'loc' | 'cam' | 'notif' | null>(null);
  const [statusError, setStatusError] = useState('');

  const checkAllPermissions = useCallback(async () => {
    if (typeof window === 'undefined') return;

    // 1. Check Notification
    let nextNotif: PermState = 'unsupported' as PermState;
    if ('Notification' in window) {
      if (Notification.permission === 'granted') nextNotif = 'granted';
      else if (Notification.permission === 'denied') nextNotif = 'denied';
      else nextNotif = 'prompt';
    } else {
      nextNotif = 'unavailable';
    }

    // 2. Check Geolocation
    let nextLoc: PermState = 'geolocation' in navigator ? 'prompt' : 'unavailable';
    if ('geolocation' in navigator && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'geolocation' });
        nextLoc = res.state as PermState;
      } catch {
        // leave as prompt
      }
    }

    // 3. Check Camera
    let nextCam: PermState =
      typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
        ? 'prompt'
        : 'unavailable';
    if (navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        nextCam = res.state as PermState;
      } catch {
        try {
          if (localStorage.getItem(CAM_SAVED_KEY) === '1') nextCam = 'granted';
        } catch {
          // ignore
        }
      }
    } else {
      try {
        if (localStorage.getItem(CAM_SAVED_KEY) === '1') nextCam = 'granted';
      } catch {
        // ignore
      }
    }

    setNotifState(nextNotif);
    setLocState(nextLoc);
    setCamState(nextCam);

    const allOk =
      (nextLoc === 'granted' || nextLoc === 'unavailable') &&
      (nextCam === 'granted' || nextCam === 'unavailable') &&
      (nextNotif === 'granted' || nextNotif === 'unavailable');

    if (allOk) {
      setVerifiedDone(true);
      try {
        localStorage.setItem(GATED_DISMISSED_OK_KEY, '1');
      } catch {
        // ignore
      }
    } else {
      setVerifiedDone(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void checkAllPermissions();
    }, 0);
    return () => window.clearTimeout(id);
  }, [checkAllPermissions]);

  useEffect(() => {
    if (user?.uid && notifState === 'granted') {
      syncWebPushIfGranted(user.uid);
    }
  }, [user?.uid, notifState]);

  // Listen for custom open trigger (e.g. from Profile -> App Permissions)
  useEffect(() => {
    const handler = () => {
      setVerifiedDone(false);
      checkAllPermissions();
    };
    window.addEventListener('instantatoz:open-permissions', handler);
    return () => window.removeEventListener('instantatoz:open-permissions', handler);
  }, [checkAllPermissions]);

  const requestLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocState('unavailable');
      return;
    }
    setBusyPerm('loc');
    setStatusError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        try {
          sessionStorage.setItem(
            'instantatoz_last_coords',
            JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude })
          );
        } catch {
          // ignore
        }
        setLocState('granted');
        setBusyPerm(null);
      },
      (err) => {
        if (err.code === 1) {
          setLocState('denied');
          setStatusError(
            t(
              'Location was blocked in your browser settings. Tap the lock/settings icon near the URL bar and set Location to Allow.',
              'ब्राउज़र में लोकेशन ब्लॉक है। ऊपर URL बार के पास ताला (🔒) या Settings आइकन से Location को Allow करें।'
            )
          );
        } else {
          setStatusError(err.message || 'Location request failed. Turn on phone GPS and try again.');
        }
        setBusyPerm(null);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const requestCamera = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setCamState('unavailable');
      return;
    }
    setBusyPerm('cam');
    setStatusError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setCamState('granted');
      try {
        localStorage.setItem(CAM_SAVED_KEY, '1');
      } catch {
        // ignore
      }
    } catch (err: any) {
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCamState('unavailable');
      } else {
        setCamState('denied');
        setStatusError(
          t(
            'Camera permission was denied. Allow Camera in browser site settings for photo upload & KYC.',
            'कैमरा अनुमति अस्वीकृत है। फोटो और वेरिफिकेशन के लिए ब्राउज़र सेटिंग्स से Camera को Allow करें।'
          )
        );
      }
    } finally {
      setBusyPerm(null);
    }
  };

  const requestNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifState('unavailable');
      return;
    }
    setBusyPerm('notif');
    setStatusError('');
    try {
      await registerPwaServiceWorker().catch(() => null);
      if (user?.uid) {
        await enableWebPushForUser(user.uid);
      } else {
        await Notification.requestPermission();
      }
      if (Notification.permission === 'granted') {
        setNotifState('granted');
      } else if (Notification.permission === 'denied') {
        setNotifState('denied');
        setStatusError(
          t(
            'Notifications are blocked in browser settings. Enable Notifications under site settings to receive job updates.',
            'नोटिफिकेशन ब्लॉक हैं। जॉब अपडेट पाने के लिए ब्राउज़र साइट सेटिंग्स में Notifications को Allow करें।'
          )
        );
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Could not enable notifications.');
    } finally {
      setBusyPerm(null);
    }
  };

  const locReady = locState === 'granted' || locState === 'unavailable';
  const camReady = camState === 'granted' || camState === 'unavailable';
  const notifReady = notifState === 'granted' || notifState === 'unavailable';
  const allGranted = locReady && camReady && notifReady;
  const grantedCount = [locReady, camReady, notifReady].filter(Boolean).length;

  useEffect(() => {
    if (allGranted) {
      try {
        localStorage.setItem(GATED_DISMISSED_OK_KEY, '1');
      } catch {
        // ignore
      }
    }
  }, [allGranted]);

  if (verifiedDone) return null;

  const permRows = [
    {
      key: 'loc' as const,
      title: t('Location Access (GPS)', 'लोकेशन की अनुमति (GPS)'),
      desc: t(
        'Mandatory to match nearby workers & open Google Maps navigation.',
        'पास के कामगार खोजने और Worker को सही Google Map लोकेशन देने के लिए अनिवार्य।'
      ),
      state: locState,
      ready: locReady,
      icon: MapPin,
      onAllow: requestLocation,
    },
    {
      key: 'cam' as const,
      title: t('Camera Access', 'कैमरा की अनुमति'),
      desc: t(
        'Mandatory for worker profile photo & verification.',
        'प्रोफ़ाइल फोटो व वेरिफिकेशन अपलोड करने के लिए अनिवार्य।'
      ),
      state: camState,
      ready: camReady,
      icon: Camera,
      onAllow: requestCamera,
    },
    {
      key: 'notif' as const,
      title: t('Notifications', 'नोटिफिकेशन अनुमति'),
      desc: t(
        'Mandatory so booking alerts, OTP & Admin notices arrive instantly.',
        'ताकि बुकिंग, OTP और Admin के ज़रूरी अलर्ट आपको तुरंत मिलते रहें।'
      ),
      state: notifState,
      ready: notifReady,
      icon: Bell,
      onAllow: requestNotifications,
    },
  ];

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-5 my-auto">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
              {t(`Required Permissions (${grantedCount}/3)`, `अनिवार्य अनुमतियाँ (${grantedCount}/3)`)}
            </span>
            <h2 className="font-plus-jakarta text-lg font-bold text-gray-900 mt-1">
              {t('Enable Required App Permissions', 'ऐप चलाने के लिए ज़रूरी अनुमति दें')}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {t(
                'Both Customers & Workers must allow Location, Camera & Notifications to use Instantatoz.',
                'ग्राहक और कामगार दोनों के लिए Location, Camera और Notification की अनुमति देना अनिवार्य है।'
              )}
            </p>
          </div>
        </div>

        {statusError && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{statusError}</span>
          </div>
        )}

        <div className="space-y-3">
          {permRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.key}
                className={`p-3.5 rounded-2xl border transition-colors flex items-center justify-between gap-3 ${
                  row.ready
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : row.state === 'denied'
                      ? 'bg-red-50/60 border-red-200'
                      : 'bg-slate-50 border-gray-200'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      row.ready ? 'bg-emerald-600 text-white' : 'bg-white text-blue-600 border border-gray-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900">{row.title}</p>
                    <p className="text-[11px] text-gray-600 leading-snug">{row.desc}</p>
                  </div>
                </div>

                {row.ready ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    {row.state === 'unavailable' ? 'OK' : t('Allowed', 'चालू')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={row.onAllow}
                    disabled={busyPerm === row.key}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shrink-0 disabled:opacity-60"
                  >
                    {busyPerm === row.key ? '...' : row.state === 'denied' ? t('Retry', 'पुनः प्रयास') : t('Allow', 'अनुमति दें')}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={checkAllPermissions}
            className="p-3 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50"
            title={t('Recheck Permissions', 'दोबारा जाँचें')}
            aria-label="Recheck permissions"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!allGranted}
            onClick={() => setVerifiedDone(true)}
            className="flex-1 py-3 px-4 bg-blue-700 hover:bg-blue-800 disabled:bg-gray-300 disabled:text-gray-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            {allGranted
              ? t('Continue to Instantatoz App', 'Instantatoz ऐप में प्रवेश करें')
              : t('Allow All 3 Permissions to Continue', 'आगे बढ़ने के लिए तीनों अनुमति दें')}
            {allGranted && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
