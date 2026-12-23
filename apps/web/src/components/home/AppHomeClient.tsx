'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  MapPin,
  Briefcase,
  ArrowRight,
  ChevronDown,
  KeyRound,
  ClipboardList,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { useRoleMode } from '@/components/providers/RoleModeProvider';
import {
  UTTARAKHAND_BLOCKS,
  fetchActiveCategoriesClient,
  fetchServiceAreasClient,
  type WebCategory,
  type WebServiceArea,
} from '@/lib/categories-client';
import { InstallPwaButton } from '@/components/pwa/InstallPwaButton';

const AREA_KEY = 'instantatoz_area';
const ACTIVE_STATUSES = [
  'FINDING_WORKERS',
  'SEARCHING',
  'WORKER_ASSIGNED',
  'FULLY_ASSIGNED',
  'WORKER_ARRIVING',
  'WORKER_ARRIVED',
  'OTP_VERIFIED',
  'IN_PROGRESS',
];

function getMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  return Date.parse(String(val)) || 0;
}

export function AppHomeClient() {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const { roleMode: mode, setRoleMode, workerProfile, workerChecked, isApprovedWorker } = useRoleMode();
  const searchParams = useSearchParams();
  const paramMode = searchParams.get('mode');

  const [district, setDistrict] = useState('Uttarkashi');
  const [block, setBlock] = useState('');
  const [areaOpen, setAreaOpen] = useState(false);

  const [serviceAreas, setServiceAreas] = useState<WebServiceArea[]>([]);
  const [categories, setCategories] = useState<WebCategory[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const [activeBooking, setActiveBooking] = useState<any>(null);
  const [activeBookingOtp, setActiveBookingOtp] = useState<string | null>(null);

  useEffect(() => {
    if (paramMode === 'worker' || paramMode === 'customer') {
      setRoleMode(paramMode, { navigate: false });
    }
    try {
      const savedAreaRaw = localStorage.getItem(AREA_KEY);
      if (savedAreaRaw) {
        const parsed = JSON.parse(savedAreaRaw);
        if (parsed?.district) setDistrict(String(parsed.district));
        if (typeof parsed?.block === 'string') setBlock(parsed.block);
      }
    } catch {
      // ignore storage errors
    }

    fetchServiceAreasClient().then(setServiceAreas);
  }, [paramMode, setRoleMode]);

  useEffect(() => {
    setLoadingCats(true);
    fetchActiveCategoriesClient(district, block)
      .then(setCategories)
      .finally(() => setLoadingCats(false));
  }, [district, block]);

  // Listen to user's latest active booking
  useEffect(() => {
    if (!user?.uid) {
      setActiveBooking(null);
      return;
    }

    const unsubJobs = onSnapshot(
      query(
        collection(db, 'jobs'),
        where('customerId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        const active = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((j) => ACTIVE_STATUSES.includes(j.status))
          .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setActiveBooking(active[0] || null);
      },
      () => {}
    );

    return () => {
      unsubJobs();
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !activeBooking?.id) {
      setActiveBookingOtp(null);
      return;
    }
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch(`/api/jobs/${activeBooking.id}/secrets`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success) {
          setActiveBookingOtp(json.otp || null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, activeBooking?.id]);

  const updateArea = (nextDistrict: string, nextBlock: string) => {
    setDistrict(nextDistrict);
    setBlock(nextBlock);
    try {
      localStorage.setItem(AREA_KEY, JSON.stringify({ district: nextDistrict, block: nextBlock }));
    } catch {
      // ignore
    }
  };

  const districtOptions = useMemo(() => {
    const set = new Set<string>(Object.keys(UTTARAKHAND_BLOCKS));
    serviceAreas.forEach((a) => {
      if (a.district) set.add(a.district);
    });
    return Array.from(set).sort();
  }, [serviceAreas]);

  const blockOptions = useMemo(() => {
    const set = new Set<string>(UTTARAKHAND_BLOCKS[district] || []);
    serviceAreas.forEach((a) => {
      if (a.district.toLowerCase() === district.toLowerCase()) set.add(a.name);
    });
    return Array.from(set).sort();
  }, [district, serviceAreas]);

  return (
    <div className="pt-16 pb-10 px-3 sm:px-5 max-w-3xl mx-auto space-y-4">
      {/* Location Selector Strip (Role toggle now lives cleanly in the top header bar) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setAreaOpen((o) => !o)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">
                {t('Your Service Area', 'आपका क्षेत्र (ज़िला / ब्लॉक)')}
              </p>
              <p className="text-sm font-bold text-gray-900 truncate">
                {district}
                {block ? ` · ${block}` : ` · ${t('All Blocks', 'सभी ब्लॉक')}`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 shrink-0">
            {t('Change', 'बदलें')}
            <ChevronDown className={`w-4 h-4 transition-transform ${areaOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>

        {areaOpen && (
          <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-slate-50/70 grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                {t('District', 'ज़िला')}
              </label>
              <select
                value={district}
                onChange={(e) => updateArea(e.target.value, '')}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium"
              >
                {districtOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                {t('Block / Tehsil', 'ब्लॉक / तहसील')}
              </label>
              <select
                value={block}
                onChange={(e) => {
                  updateArea(district, e.target.value);
                  setAreaOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium"
              >
                <option value="">{t('All Blocks', 'सभी ब्लॉक')}</option>
                {blockOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================
          MODE 1: CUSTOMER APP VIEW
         ============================================================ */}
      {mode === 'customer' ? (
        <div className="space-y-4">
          {/* Active Booking Banner if customer has an ongoing job */}
          {activeBooking && (
            <Link
              href={`/jobs/${activeBooking.id}`}
              className="block bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl p-4 shadow-md"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                  {t('Active Booking', 'चालू बुकिंग')} • {activeBooking.status?.replace(/_/g, ' ')}
                </span>
                <span className="text-xs font-semibold flex items-center gap-1">
                  {t('Track', 'देखें')} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="font-bold text-base">{activeBooking.category}</p>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-blue-100">
                {(activeBookingOtp || activeBooking.otp) && (
                  <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-1 rounded-lg font-mono font-bold text-white">
                    <KeyRound className="w-3.5 h-3.5" />
                    Start OTP: {activeBookingOtp || activeBooking.otp}
                  </span>
                )}
                {activeBooking.workerName && (
                  <span>👷 {activeBooking.workerName}</span>
                )}
              </div>
            </Link>
          )}

          {/* One-Tap Service Categories Grid */}
          <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-plus-jakarta text-base sm:text-lg font-bold text-gray-900">
                  {t('Select Work Category', 'कौन सा काम करवाना है? चुनें')}
                </h1>
                <p className="text-xs text-gray-500">
                  {t('Tap a service below for instant 1-step booking', 'नीचे किसी भी सेवा पर टैप करें और तुरंत बुक करें')}
                </p>
              </div>
              <Link
                href={`/post-job?district=${encodeURIComponent(district)}&block=${encodeURIComponent(block)}`}
                className="text-xs font-bold text-blue-600 hover:underline shrink-0"
              >
                {t('All →', 'सभी →')}
              </Link>
            </div>

            {loadingCats ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {categories.map((cat) => {
                  const params = new URLSearchParams({
                    category: cat.name,
                    district,
                    ...(block ? { block } : {}),
                  });
                  return (
                    <Link
                      key={cat.id}
                      href={`/post-job?${params.toString()}`}
                      className="p-3.5 rounded-2xl border border-gray-200 hover:border-blue-500 hover:bg-blue-50/40 active:scale-[0.98] transition-all flex flex-col justify-between gap-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-2xl">{cat.icon}</span>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          ₹{cat.baseRate}/hr
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-gray-900 leading-snug line-clamp-2">
                        {lang === 'hi' && cat.nameHindi ? cat.nameHindi : cat.name}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Customer Quick Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/find-a-worker"
              className="bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 transition-colors flex items-center gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                  {t('Nearby Map', 'पास के कामगार')}
                </p>
                <p className="text-[11px] text-gray-500 truncate">
                  {t('Live GPS workers', 'लाइव मैप पर देखें')}
                </p>
              </div>
            </Link>

            <Link
              href="/my-jobs"
              className="bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 transition-colors flex items-center gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                  {t('My Bookings', 'मेरी बुकिंग')}
                </p>
                <p className="text-[11px] text-gray-500 truncate">
                  {t('Live OTPs & Status', 'OTP व स्टेटस देखें')}
                </p>
              </div>
            </Link>
          </div>
        </div>
      ) : (
        /* ============================================================
           MODE 2: WORKER APP VIEW
           ============================================================ */
        <div className="space-y-4">
          {!user ? (
            <div className="bg-white rounded-3xl border-2 border-emerald-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Briefcase className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="font-plus-jakarta text-lg sm:text-xl font-bold text-gray-900">
                    {t('Earn Hourly as a Worker', 'Worker बनकर रोज़ कमाई करें')}
                  </h1>
                  <p className="text-xs text-gray-500">
                    {t('Simple 2-minute Google setup — work in your own block', 'Google से 2 मिनट में रजिस्टर करें और अपने क्षेत्र में काम पाएँ')}
                  </p>
                </div>
              </div>

              <div className="bg-emerald-50/70 rounded-2xl p-4 space-y-2 text-xs sm:text-sm text-emerald-950">
                <p className="font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  {t('Sign in once with Google (no SMS OTP wait)', 'Google से 1-क्लिक लॉगिन (SMS OTP की झंझट नहीं)')}
                </p>
                <p className="font-semibold flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  {t('Choose your District, Block & Skill category', 'अपना ज़िला, ब्लॉक और काम की श्रेणी चुनें')}
                </p>
                <p className="font-semibold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  {t('Accept jobs, enter Customer OTP & withdraw money', 'काम स्वीकारें, Customer OTP डालें और पैसे निकालें')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href="/login?redirect=/become-a-worker/register"
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2"
                >
                  {t('Sign In & Join as Worker', 'लॉगिन करें व Worker बनें')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/become-a-worker"
                  className="py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl text-sm text-center"
                >
                  {t('How it Works', 'नियम पढ़ें')}
                </Link>
              </div>
            </div>
          ) : !workerChecked ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              {t('Loading your Worker status...', 'आपका Worker प्रोफ़ाइल लोड हो रहा है...')}
            </div>
          ) : isApprovedWorker ? (
            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-3xl p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                    {workerProfile.workerNumber} • {workerProfile.isOnline ? '🟢 ONLINE' : '⚪ OFFLINE'}
                  </span>
                  <h1 className="font-plus-jakarta text-xl font-bold mt-2">
                    {workerProfile.name || user.displayName}
                  </h1>
                  <p className="text-xs text-emerald-100">{workerProfile.category}</p>
                </div>
                <UserCheck className="w-10 h-10 text-emerald-100 shrink-0" />
              </div>

              <Link
                href="/become-a-worker/dashboard"
                className="w-full py-3 px-4 bg-white text-emerald-800 hover:bg-emerald-50 font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm"
              >
                {t('Open Worker Duty & Jobs Dashboard', 'Worker डैशबोर्ड खोलें (Jobs / Duty / Wallet)')}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : workerProfile ? (
            <div className="bg-white rounded-3xl border-2 border-amber-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-mono text-gray-400">{workerProfile.workerNumber}</p>
                  <h1 className="font-bold text-lg text-gray-900">
                    {t('Worker Application Status:', 'आवेदन की स्थिति:')}{' '}
                    <span className="text-amber-700">{workerProfile.verificationStatus}</span>
                  </h1>
                </div>
              </div>
              <Link
                href="/become-a-worker/status"
                className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2"
              >
                {t('View Application Details', 'पूरा स्टेटस देखें')}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border-2 border-emerald-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Briefcase className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="font-plus-jakarta text-lg font-bold text-gray-900">
                    {t('Complete Worker Registration', 'अपना Worker रजिस्ट्रेशन पूरा करें')}
                  </h1>
                  <p className="text-xs text-gray-500">
                    {t('Takes 2 minutes — start receiving jobs in your block', 'सिर्फ 2 मिनट लगेंगे — अपने ब्लॉक में तुरंत काम पाएँ')}
                  </p>
                </div>
              </div>
              <Link
                href="/become-a-worker/register"
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2"
              >
                {t('Open Registration Form', 'रजिस्ट्रेशन फॉर्म भरें')}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {/* Hourly Rates in Selected Area */}
          <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
            <h2 className="font-bold text-sm text-gray-900">
              {t(`Category Rates in ${district}`, `${district} में श्रेणियाँ व घंटे के रेट`)}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categories.slice(0, 6).map((cat) => (
                <div
                  key={cat.id}
                  className="p-3 rounded-xl bg-slate-50 border border-gray-100 flex items-center gap-2.5"
                >
                  <span className="text-xl">{cat.icon}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-900 truncate">
                      {lang === 'hi' && cat.nameHindi ? cat.nameHindi : cat.name}
                    </p>
                    <p className="text-[11px] font-bold text-emerald-700">₹{cat.baseRate}/hr</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Safety + Compact App Install Strip */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-gray-600">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            {t(
              'OTP-verified Start/End • Save to Phone Home Screen',
              'OTP से सुरक्षित काम • वेबसाइट को होम स्क्रीन पर ऐप की तरह सेव करें'
            )}
          </span>
        </div>
        <InstallPwaButton variant="outline" className="w-full sm:w-auto py-2 px-4 text-xs" />
      </div>
    </div>
  );
}
