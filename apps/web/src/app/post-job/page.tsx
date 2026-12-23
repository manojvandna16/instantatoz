'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import Link from 'next/link';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  IndianRupee,
  Loader2,
  MapPin,
  ShieldCheck,
  AlertCircle,
  Zap,
  Calendar,
  Clock,
  Info,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { SafePaymentLockCard } from '@/components/booking/SafePaymentLockCard';
import {
  UTTARAKHAND_BLOCKS,
  fetchActiveCategoriesClient,
  fetchServiceAreasClient,
  getCategoryWorkPresets,
  getLocalIsoDate,
  formatScheduledTime12h,
  type WebCategory,
  type WebServiceArea,
} from '@/lib/categories-client';

type ScheduleType = 'INSTANT' | 'SCHEDULED';
type ScheduleDayChoice = 'TODAY' | 'TOMORROW' | 'DAY_AFTER' | 'CUSTOM';

function formatShortDateDisplay(isoDate: string): string {
  if (!isoDate) return '';
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function PostJobContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { lang, t } = useLang();
  const [scriptLoaded, setScriptLoaded] = useState(false);

  const paramCategory = searchParams.get('category') || '';
  const paramDistrict = searchParams.get('district') || '';
  const paramBlock = searchParams.get('block') || '';

  const [step, setStep] = useState<1 | 2>(1);
  const [district, setDistrict] = useState(paramDistrict || 'Uttarkashi');
  const [block, setBlock] = useState(paramBlock || '');
  const [address, setAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const autoGpsTriedRef = useRef(false);

  const [categories, setCategories] = useState<WebCategory[]>([]);
  const [serviceAreas, setServiceAreas] = useState<WebServiceArea[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<WebCategory | null>(null);
  const [autoAppliedParam, setAutoAppliedParam] = useState(false);

  const [description, setDescription] = useState('');
  const [hours, setHours] = useState(1); // Default 1h
  const [workersCount, setWorkersCount] = useState(1);

  // Schedule state (Default = INSTANT)
  const todayIso = useMemo(() => getLocalIsoDate(0), []);
  const tomorrowIso = useMemo(() => getLocalIsoDate(1), []);
  const dayAfterIso = useMemo(() => getLocalIsoDate(2), []);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('INSTANT');
  const [scheduleDayChoice, setScheduleDayChoice] = useState<ScheduleDayChoice>('TOMORROW');
  const [customDate, setCustomDate] = useState(() => getLocalIsoDate(1));
  const [scheduledTime, setScheduledTime] = useState('10:00');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?redirect=/post-job');
    }
  }, [user, authLoading, router]);

  const tryAutoAttachGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(nextCoords);
        try {
          sessionStorage.setItem('instantatoz_last_coords', JSON.stringify(nextCoords));
        } catch {
          // ignore
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  useEffect(() => {
    if (!paramDistrict) {
      try {
        const raw = localStorage.getItem('instantatoz_area');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.district) setDistrict(String(parsed.district));
          if (typeof parsed?.block === 'string' && !paramBlock) setBlock(parsed.block);
        }
      } catch {
        // ignore
      }
    }

    fetchServiceAreasClient().then(setServiceAreas);

    // Pre-capture cached or automatic GPS
    try {
      const cachedCoords = sessionStorage.getItem('instantatoz_last_coords');
      if (cachedCoords) {
        const p = JSON.parse(cachedCoords);
        if (typeof p?.lat === 'number' && typeof p?.lng === 'number') {
          setCoords({ lat: p.lat, lng: p.lng });
        }
      }
    } catch {
      // ignore
    }
    tryAutoAttachGps();

    if (user?.uid) {
      getDoc(doc(db, 'users', user.uid))
        .then((snap) => {
          if (snap.exists()) {
            const d = snap.data();
            if (d.name) setCustomerName(d.name);
            if (d.phone) setCustomerPhone(d.phone);
            if (d.addressString) setAddress(d.addressString);
            if (!paramDistrict && typeof d.address === 'object' && d.address) {
              if (d.address.district) setDistrict(d.address.district);
              if (d.address.tehsil && !paramBlock) setBlock(d.address.tehsil);
            }
          } else if (user.displayName) {
            setCustomerName(user.displayName);
          }
        })
        .catch(() => {});
    }
  }, [user, paramDistrict, paramBlock]);

  // Also ensure GPS triggers cleanly when arriving on Step 2 if still unattached
  useEffect(() => {
    if (step === 2 && !coords && !autoGpsTriedRef.current) {
      autoGpsTriedRef.current = true;
      tryAutoAttachGps();
    }
  }, [step, coords]);

  useEffect(() => {
    fetchActiveCategoriesClient(district, block).then((list) => {
      setCategories(list);
      if (paramCategory && !autoAppliedParam) {
        const matched = list.find(
          (c) => c.name.toLowerCase() === paramCategory.trim().toLowerCase()
        );
        if (matched) {
          setSelectedCategory(matched);
          setAutoAppliedParam(true);
          setStep(2);
          return;
        }
      }
      if (selectedCategory) {
        const updated = list.find((c) => c.name === selectedCategory.name);
        setSelectedCategory(updated || null);
      }
    });
  }, [district, block, paramCategory, autoAppliedParam]);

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

  const hourlyRate = selectedCategory?.baseRate || 150;
  const totalAmount = hourlyRate * Math.max(1, hours) * Math.max(1, workersCount);

  const categoryPresets = useMemo(
    () => getCategoryWorkPresets(selectedCategory?.name),
    [selectedCategory?.name]
  );

  const effectiveScheduledDate = useMemo(() => {
    if (scheduleDayChoice === 'TODAY') return todayIso;
    if (scheduleDayChoice === 'TOMORROW') return tomorrowIso;
    if (scheduleDayChoice === 'DAY_AFTER') return dayAfterIso;
    return customDate || tomorrowIso;
  }, [scheduleDayChoice, customDate, todayIso, tomorrowIso, dayAfterIso]);

  const scheduleSummaryText = useMemo(() => {
    if (scheduleType === 'INSTANT') {
      return t('⚡ Instant (Right Now)', '⚡ तुरंत अभी (Instant)');
    }
    const dayTag =
      scheduleDayChoice === 'TODAY'
        ? t('Today', 'आज')
        : scheduleDayChoice === 'TOMORROW'
          ? t('Tomorrow', 'कल')
          : scheduleDayChoice === 'DAY_AFTER'
            ? t('Day After', 'परसों')
            : '';
    const shortDate = formatShortDateDisplay(effectiveScheduledDate);
    const time12 = formatScheduledTime12h(scheduledTime);
    const dateLabel = dayTag ? `${dayTag} (${shortDate})` : shortDate;
    return `📅 ${dateLabel}${time12 ? ` · ${time12}` : ''}`;
  }, [scheduleType, scheduleDayChoice, effectiveScheduledDate, scheduledTime, t]);

  const handleSelectCategory = (cat: WebCategory) => {
    if (selectedCategory?.name !== cat.name) {
      // Clear description if it was just a quick preset tag from another category
      const oldPresets = getCategoryWorkPresets(selectedCategory?.name);
      const isOldPreset = oldPresets.tags.some((tg) => tg.en === description || tg.hi === description);
      if (isOldPreset) {
        setDescription('');
      }
    }
    setSelectedCategory(cat);
    setStep(2);
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError(t('Geolocation is not supported by your browser.', 'ब्राउज़र में GPS उपलब्ध नहीं है।'));
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(nextCoords);
        try {
          sessionStorage.setItem('instantatoz_last_coords', JSON.stringify(nextCoords));
        } catch {
          // ignore
        }
        setLocating(false);
      },
      (err) => {
        setError(`${t('Could not detect GPS', 'GPS नहीं मिल पाया')} (${err.message}).`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePayAndPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedCategory) return;
    if (!description.trim()) {
      setError(t('Please select or describe what work needs to be done.', 'कृपया ऊपर से काम चुनें या थोड़ा विवरण लिखें।'));
      return;
    }
    if (!address.trim()) {
      setError(t('Please enter your complete address or landmark.', 'कृपया अपना पूरा पता या नज़दीकी पहचान लिखें।'));
      return;
    }
    if (scheduleType === 'SCHEDULED' && (!effectiveScheduledDate || !scheduledTime)) {
      setError(t('Please select date and time for your scheduled booking.', 'कृपया अपनी बुकिंग की तारीख और समय चुनें।'));
      return;
    }
    if (!scriptLoaded && typeof window.Razorpay === 'undefined') {
      setError(t('Payment script is still loading. Try again in a moment.', 'पेमेंट सिस्टम लोड हो रहा है, कृपया 1 सेकंड बाद फिर दबाएँ।'));
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const token = await user.getIdToken();
      const fullAddr = [address.trim(), block, district].filter(Boolean).join(', ');
      const scheduledAtIso =
        scheduleType === 'SCHEDULED' && effectiveScheduledDate && scheduledTime
          ? new Date(`${effectiveScheduledDate}T${scheduledTime}:00`).toISOString()
          : null;

      const orderRes = await fetch('/api/mobile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'createRazorpayOrder',
          data: {
            jobData: {
              customerName: customerName || user.displayName || 'Customer',
              customerPhone: customerPhone || user.phoneNumber || '',
              category: selectedCategory.name,
              categoryHindi: selectedCategory.nameHindi || null,
              categoryDescription: selectedCategory.description || null,
              description: description.trim(),
              address: fullAddr,
              district,
              tehsil: block,
              state: 'Uttarakhand',
              latitude: coords?.lat || 0,
              longitude: coords?.lng || 0,
              hourlyRate,
              estimatedHours: Math.max(1, hours),
              requiredWorkers: Math.max(1, workersCount),
              scheduleType,
              scheduleDayKey: scheduleType === 'INSTANT' ? 'NOW' : scheduleDayChoice,
              scheduledDate: scheduleType === 'SCHEDULED' ? effectiveScheduledDate : null,
              scheduledTime: scheduleType === 'SCHEDULED' ? scheduledTime : null,
              scheduledAt: scheduledAtIso,
              scheduleLabel: scheduleSummaryText,
            },
          },
        }),
      });

      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson.success) {
        throw new Error(orderJson.error || 'Failed to initiate payment order.');
      }

      const rzp = new (window as any).Razorpay({
        key: orderJson.key || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
        amount: orderJson.amount,
        currency: orderJson.currency || 'INR',
        name: 'InstantAtoz',
        description: `${selectedCategory.name} — ${scheduleType === 'INSTANT' ? 'Instant' : effectiveScheduledDate}`,
        order_id: orderJson.order_id,
        prefill: {
          name: customerName || user.displayName || undefined,
          email: user.email || undefined,
          contact: customerPhone || user.phoneNumber || undefined,
        },
        theme: { color: '#2563eb' },
        modal: {
          ondismiss: async () => {
            setSubmitting(false);
            setError(t('Payment cancelled. Your job was not posted.', 'पेमेंट रद्द हो गया — आपकी बुकिंग अभी पोस्ट नहीं हुई।'));
            try {
              const dismissToken = await user.getIdToken();
              await fetch('/api/mobile', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${dismissToken}`,
                },
                body: JSON.stringify({
                  action: 'abandonPendingOrder',
                  data: { jobId: orderJson.jobId },
                }),
              });
            } catch {
              // Non-blocking cleanup
            }
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const freshToken = await user.getIdToken();
            const verifyRes = await fetch('/api/mobile', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${freshToken}`,
              },
              body: JSON.stringify({
                action: 'verifyPayment',
                data: {
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  jobId: orderJson.jobId,
                },
              }),
            });
            const verifyJson = await verifyRes.json();
            if (!verifyRes.ok || !verifyJson.success) {
              throw new Error(verifyJson.error || 'Payment verification failed');
            }
            router.replace(`/jobs/${orderJson.jobId}`);
          } catch (verifyErr: any) {
            setError(verifyErr?.message || 'Payment verification failed');
            setSubmitting(false);
          }
        },
      });

      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Could not post job. Please try again.');
      setSubmitting(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        onLoad={() => setScriptLoaded(true)}
      />

      <div className="pt-16 pb-24 px-3 sm:px-5 max-w-2xl mx-auto">
        <div className="flex items-center justify-between py-3 mb-2">
          <div>
            <Link href="/app" className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 mb-0.5">
              <ArrowLeft className="w-3.5 h-3.5" /> {t('App Home', 'ऐप होम')}
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 font-plus-jakarta">
              {t('Book a Worker', 'कामगार बुक करें')}
            </h1>
          </div>
          <span className="text-xs font-bold bg-blue-100 text-blue-700 px-3 py-1 rounded-full">
            {t(`Step ${step} / 2`, `चरण ${step} / 2`)}
          </span>
        </div>

        {!customerPhone && !user.phoneNumber && (
          <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              {t(
                'Save your 10-digit mobile number in Profile so workers can call you.',
                'अपनी प्रोफ़ाइल में 10-अंकीय मोबाइल नंबर सेव कर लें ताकि कामगार आपको कॉल कर सकें।'
              )}
            </span>
            <Link href="/profile" className="font-bold text-amber-800 underline">
              {t('Save Number →', 'नंबर सेव करें →')}
            </Link>
          </div>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 ? (
          <div className="space-y-4">
            {/* District & Block Scope */}
            <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 shadow-xs">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                {t('Service Area', 'सेवा क्षेत्र चुनें')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">
                    {t('District', 'ज़िला')}
                  </label>
                  <select
                    value={district}
                    onChange={(e) => {
                      setDistrict(e.target.value);
                      setBlock('');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {districtOptions.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">
                    {t('Block / Tehsil', 'ब्लॉक / तहसील')}
                  </label>
                  <select
                    value={block}
                    onChange={(e) => setBlock(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">{t('All Blocks', 'सभी ब्लॉक')}</option>
                    {blockOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Category Selection */}
            <div className="bg-white rounded-3xl border border-gray-200 p-4 shadow-xs">
              <h2 className="text-sm font-bold text-gray-900 mb-3">
                {t('What help do you need?', 'कौन सा काम करवाना है?')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {categories.map((cat) => {
                  const selected = selectedCategory?.name === cat.name;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                        selected
                          ? 'bg-blue-50 border-blue-600 shadow-sm ring-2 ring-blue-100'
                          : 'bg-white border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      <span className="text-2xl shrink-0 mt-0.5">{cat.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-sm font-bold truncate ${selected ? 'text-blue-800' : 'text-gray-900'}`}>
                            {lang === 'hi' && cat.nameHindi ? cat.nameHindi : cat.name}
                          </p>
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                            ₹{cat.baseRate}/hr
                          </span>
                        </div>
                        {cat.nameHindi && lang !== 'hi' && (
                          <p className="text-[11px] text-gray-500">{cat.nameHindi}</p>
                        )}
                        {cat.description && (
                          <p className="text-xs text-gray-600 mt-1 line-clamp-2 leading-relaxed">
                            {cat.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedCategory}
              onClick={() => setStep(2)}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors shadow-md"
            >
              {t('Continue', 'आगे बढ़ें')} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form onSubmit={handlePayAndPost} className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-5 shadow-xs">
            {/* Selected Category + Admin Work Detail Card */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-2xl shadow-xs shrink-0">
                    {selectedCategory?.icon}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-bold text-gray-900 text-base">
                        {selectedCategory?.name}
                      </p>
                      {selectedCategory?.nameHindi && (
                        <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                          {selectedCategory.nameHindi}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-700 font-bold mt-0.5">
                      ₹{hourlyRate}/hr · {district}{block ? `, ${block}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-blue-600 hover:underline px-3 py-1.5 bg-white border border-blue-200 rounded-xl shrink-0"
                >
                  {t('Change', 'बदलें')}
                </button>
              </div>

              {selectedCategory?.description && (
                <div className="bg-white rounded-xl border border-blue-100 p-3 flex items-start gap-2 text-xs text-gray-700 leading-relaxed">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p>{selectedCategory.description}</p>
                </div>
              )}
            </div>

            {/* Category-Specific Quick Work Description Chips + Input */}
            <div>
              <label className="block text-sm font-bold text-gray-800 mb-2">
                {t('Describe the Work*', 'क्या काम करवाना है?*')}
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {categoryPresets.tags.map((chip) => {
                  const chipLabel = lang === 'hi' ? chip.hi : chip.en;
                  const active = description === chipLabel;
                  return (
                    <button
                      key={chip.en}
                      type="button"
                      onClick={() => setDescription(chipLabel)}
                      className={`text-xs px-3 py-1.5 rounded-full font-medium border transition-colors text-left ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 text-gray-700 border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      {chipLabel}
                    </button>
                  );
                })}
              </div>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={lang === 'hi' ? categoryPresets.placeholderHi : categoryPresets.placeholderEn}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Quick Duration (Default 1h) & Workers Chips */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('Hours Needed (Default 1h)', 'कितने घंटे के लिए (1h डिफ़ॉल्ट)')}
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 4, 8].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHours(h)}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                        hours === h
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={hours}
                    onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-center bg-slate-50"
                    aria-label="Custom hours"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('Workers Needed', 'कितने कामगार चाहिए')}
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWorkersCount(w)}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                        workersCount === w
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={workersCount}
                    onChange={(e) => setWorkersCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-center bg-slate-50"
                    aria-label="Custom workers count"
                  />
                </div>
              </div>
            </div>

            {/* Exact Address + Auto GPS Status */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-bold text-gray-800">
                  {t('Exact Address / Landmark*', 'पूरा पता / पहचान चिह्न*')}
                </label>
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors ${
                    coords
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {locating
                    ? t('Locating...', 'GPS ले रहे हैं...')
                    : coords
                      ? t('GPS Attached ✓', 'GPS अपने आप जुड़ा ✓')
                      : t('Attach GPS', 'GPS जोड़ें')}
                </button>
              </div>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={`${t('House/Shop no, Village/Ward', 'मकान/दुकान नं, गाँव/वार्ड')} (${block || district})`}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Booking Timing Section: Instant (Default) vs Schedule (Tomorrow / Day After / Date & Time) */}
            <div className="rounded-2xl border border-gray-200 p-4 space-y-3 bg-slate-50/60">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-600" />
                  {t('When do you need the worker?', 'काम कब करवाना है?')}
                </label>
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                  {scheduleSummaryText}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setScheduleType('INSTANT')}
                  className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                    scheduleType === 'INSTANT'
                      ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-100 shadow-xs'
                      : 'bg-white border-gray-200 hover:border-emerald-300'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      scheduleType === 'INSTANT' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className={`text-xs sm:text-sm font-bold ${scheduleType === 'INSTANT' ? 'text-emerald-900' : 'text-gray-900'}`}>
                      {t('Instant (Right Now)', 'तुरंत अभी (Instant)')}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {t('Workers nearby notified immediately', 'नज़दीकी कामगार को फौरन सूचना जाएगी')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setScheduleType('SCHEDULED')}
                  className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                    scheduleType === 'SCHEDULED'
                      ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-100 shadow-xs'
                      : 'bg-white border-gray-200 hover:border-blue-300'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      scheduleType === 'SCHEDULED' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <p className={`text-xs sm:text-sm font-bold ${scheduleType === 'SCHEDULED' ? 'text-blue-900' : 'text-gray-900'}`}>
                      {t('Schedule (Tomorrow / Date)', 'कल / परसों / तय समय पर')}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {t('Choose exact day & time slot', 'अपनी पसंद की तारीख व समय चुनें')}
                    </p>
                  </div>
                </button>
              </div>

              {scheduleType === 'SCHEDULED' && (
                <div className="bg-white rounded-xl border border-blue-100 p-3.5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-gray-600 mb-1.5">
                      {t('Select Day', 'तारीख / दिन चुनें')}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { key: 'TODAY' as const, label: t('Today Later', 'आज बाद में'), sub: formatShortDateDisplay(todayIso) },
                        { key: 'TOMORROW' as const, label: t('Tomorrow', 'कल'), sub: formatShortDateDisplay(tomorrowIso) },
                        { key: 'DAY_AFTER' as const, label: t('Day After', 'परसों'), sub: formatShortDateDisplay(dayAfterIso) },
                        { key: 'CUSTOM' as const, label: t('Pick Date', 'अन्य तारीख'), sub: t('Calendar', 'कैलेंडर') },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setScheduleDayChoice(opt.key)}
                          className={`px-2.5 py-2 rounded-xl border text-center transition-colors ${
                            scheduleDayChoice === opt.key
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-gray-700 border-gray-200 hover:border-blue-300'
                          }`}
                        >
                          <p className="text-xs font-bold leading-tight">{opt.label}</p>
                          <p className={`text-[10px] mt-0.5 ${scheduleDayChoice === opt.key ? 'text-blue-100' : 'text-gray-500'}`}>
                            {opt.sub}
                          </p>
                        </button>
                      ))}
                    </div>

                    {scheduleDayChoice === 'CUSTOM' && (
                      <div className="mt-2">
                        <input
                          type="date"
                          required
                          min={todayIso}
                          value={customDate}
                          onChange={(e) => setCustomDate(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-600 mb-1.5">
                      {t('Select Time', 'कितने बजे चाहिए')}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { val: '08:00', label: t('8:00 AM', 'सुबह 8 बजे') },
                        { val: '10:00', label: t('10:00 AM', 'सुबह 10 बजे') },
                        { val: '13:00', label: t('1:00 PM', 'दोपहर 1 बजे') },
                        { val: '16:00', label: t('4:00 PM', 'शाम 4 बजे') },
                      ].map((slot) => (
                        <button
                          key={slot.val}
                          type="button"
                          onClick={() => setScheduledTime(slot.val)}
                          className={`text-xs px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
                            scheduledTime === slot.val
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-gray-700 border-gray-200 hover:border-blue-300'
                          }`}
                        >
                          {slot.label}
                        </button>
                      ))}
                      <input
                        type="time"
                        required
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-bold bg-slate-50"
                        aria-label="Select exact time"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Summary Total */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs text-blue-950 font-bold">
                  {t('Total Payable', 'कुल राशि')} ({workersCount} × {hours}h @ ₹{hourlyRate}/hr)
                </p>
                <p className="text-[11px] text-blue-800 font-semibold">
                  {scheduleSummaryText}
                </p>
                <p className="text-[11px] text-blue-700 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />{' '}
                  {t('Start & End OTP protection included', 'Start और End OTP सुरक्षा के साथ')}
                </p>
              </div>
              <div className="flex items-center text-2xl font-extrabold text-gray-900 shrink-0">
                <IndianRupee className="w-5 h-5" />
                {totalAmount}
              </div>
            </div>

            <SafePaymentLockCard />

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-3.5 rounded-2xl border border-gray-200 font-semibold text-sm text-gray-700 hover:bg-gray-50"
              >
                ← {t('Back', 'पीछे')}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-md disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {submitting
                  ? t('Opening Payment...', 'पेमेंट खुल रहा है...')
                  : t(`Pay ₹${totalAmount} & Book Now`, `₹${totalAmount} पे करें और बुक करें`)}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

export default function PostJobWebPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <PostJobContent />
    </Suspense>
  );
}
