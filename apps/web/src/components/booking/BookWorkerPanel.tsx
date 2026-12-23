'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { MapPin, Clock, IndianRupee, CheckCircle2, Loader2, AlertCircle, Lock, Zap, Calendar } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { db } from '@/lib/firebase';
import { SafePaymentLockCard } from './SafePaymentLockCard';
import {
  getCategoryWorkPresets,
  getLocalIsoDate,
  formatScheduledTime12h,
  type ScheduleType,
} from '@/lib/categories-client';

interface LiveJobSummary {
  jobNumber?: string;
  status?: string;
  otp?: string;
}

interface BookWorkerPanelProps {
  worker: {
    id: string;
    name: string;
    category: string;
    hourlyRate: number;
    isOnline: boolean;
  };
  defaultOpen?: boolean;
}

export function BookWorkerPanel({ worker, defaultOpen = false }: BookWorkerPanelProps) {
  const { user, loading: authLoading } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  const [hours, setHours] = useState(1);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('INSTANT');
  const [scheduledDate, setScheduledDate] = useState(() => getLocalIsoDate(1));
  const [scheduledTime, setScheduledTime] = useState('10:00');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedJobId, setConfirmedJobId] = useState<string | null>(null);
  const [jobLiveInfo, setJobLiveInfo] = useState<LiveJobSummary | null>(null);
  const [secretOtp, setSecretOtp] = useState<string | null>(null);
  const [savedContact, setSavedContact] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    if (!user?.uid) return;
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setSavedContact({ name: d.name, phone: d.phone });
          if (!address && d.addressString) setAddress(d.addressString);
        }
      })
      .catch(() => {});
  }, [user?.uid]);

  useEffect(() => {
    if (!open || coords) return;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 7000 }
      );
    }
  }, [open, coords]);

  useEffect(() => {
    if (!confirmedJobId) return;
    const unsub = onSnapshot(doc(db, 'jobs', confirmedJobId), (snap) => {
      if (snap.exists()) {
        setJobLiveInfo(snap.data() as LiveJobSummary);
      }
    });
    return () => unsub();
  }, [confirmedJobId]);

  useEffect(() => {
    if (!confirmedJobId || !user) return;
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch(`/api/jobs/${confirmedJobId}/secrets`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && json.otp) {
          setSecretOtp(String(json.otp));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [confirmedJobId, user]);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setError(`Could not read GPS location (${err.message}). You can still enter your address manually.`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const totalAmount = (Number(worker.hourlyRate) || 150) * Math.max(1, hours);
  const isSelfWorker = Boolean(user?.uid && user.uid === worker.id);
  const presets = getCategoryWorkPresets(worker.category);
  const scheduleLabel =
    scheduleType === 'SCHEDULED'
      ? `📅 ${scheduledDate} · ${formatScheduledTime12h(scheduledTime) || scheduledTime}`
      : '⚡ तुरंत अभी (Instant)';

  const handleBookAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!scriptLoaded && typeof window.Razorpay === 'undefined') {
      setError('Payment system is still loading. Please try again in a second.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const token = await user.getIdToken();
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
              category: worker.category || 'General',
              description: description.trim(),
              address: address.trim(),
              latitude: coords?.lat || 0,
              longitude: coords?.lng || 0,
              hourlyRate: worker.hourlyRate || 150,
              estimatedHours: Math.max(1, hours),
              requiredWorkers: 1,
              scheduleType,
              scheduleDayKey: scheduleType === 'INSTANT' ? 'NOW' : 'CUSTOM',
              scheduledDate: scheduleType === 'SCHEDULED' ? scheduledDate : null,
              scheduledTime: scheduleType === 'SCHEDULED' ? scheduledTime : null,
              scheduledAt:
                scheduleType === 'SCHEDULED' && scheduledDate
                  ? new Date(`${scheduledDate}T${scheduledTime || '10:00'}:00`).toISOString()
                  : null,
              scheduleLabel,
              customerName: savedContact.name || user.displayName || user.phoneNumber || 'Customer',
              customerPhone: savedContact.phone || user.phoneNumber || '',
              targetWorkerId: worker.id,
            },
          },
        }),
      });

      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson.success) {
        throw new Error(orderJson.error || 'Failed to initiate payment order');
      }

      const rzp = new window.Razorpay({
        key: orderJson.key || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
        amount: orderJson.amount,
        currency: orderJson.currency || 'INR',
        name: 'Instantatoz',
        description: `${worker.category} — ${worker.name}`,
        order_id: orderJson.order_id,
        prefill: {
          name: savedContact.name || user.displayName || undefined,
          email: user.email || undefined,
          contact: savedContact.phone || user.phoneNumber || undefined,
        },
        theme: { color: '#1d4ed8' },
        modal: {
          ondismiss: async () => {
            setSubmitting(false);
            setError('Payment was cancelled. Your booking was not confirmed.');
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

            setConfirmedJobId(orderJson.jobId);
            setSubmitting(false);
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Payment verification failed');
            setSubmitting(false);
          }
        },
      });

      rzp.on('payment.failed', (resp: { error?: { description?: string } }) => {
        setError(resp.error?.description || 'Payment failed');
        setSubmitting(false);
      });

      rzp.open();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start booking');
      setSubmitting(false);
    }
  };

  if (confirmedJobId) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-lg font-bold text-green-900">Booking Confirmed!</h3>
            <p className="text-sm text-green-800 mt-1">
              Payment verified. We have notified <strong>{worker.name}</strong> about your job request.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-green-100 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500 text-xs block">Job Reference</span>
            <span className="font-mono font-bold text-gray-900">
              {jobLiveInfo?.jobNumber || confirmedJobId}
            </span>
          </div>
          <div>
            <span className="text-gray-500 text-xs block">Status</span>
            <span className="font-semibold text-blue-700">
              {jobLiveInfo?.status || 'FINDING_WORKERS'}
            </span>
          </div>
          {(secretOtp || jobLiveInfo?.otp) && (
            <div>
              <span className="text-gray-500 text-xs block">Start Work OTP</span>
              <span className="font-mono font-bold text-lg text-emerald-700">{secretOtp || jobLiveInfo?.otp}</span>
            </div>
          )}
        </div>

        <p className="text-xs text-green-700">
          Share the Start Work OTP only when the worker arrives at your location to begin the job timer.
        </p>

        <Link
          href={`/jobs/${confirmedJobId}`}
          className="inline-flex items-center justify-center w-full mt-2 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold transition-colors"
        >
          Track Booking & Live OTPs →
        </Link>
      </div>
    );
  }

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        onLoad={() => setScriptLoaded(true)}
        onError={() => setError('Failed to load Razorpay checkout script')}
        strategy="lazyOnload"
      />

      {!open ? (
        <div className="pt-4">
          <button
            type="button"
            onClick={() => setOpen(true)}
            disabled={!worker.isOnline}
            className="w-full py-4 bg-blue-700 hover:bg-blue-800 text-white font-bold text-lg rounded-xl shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {worker.isOnline ? `Book ${worker.name} (₹${worker.hourlyRate}/hr)` : 'Worker Currently Offline'}
          </button>
          {!worker.isOnline && (
            <p className="text-center text-sm text-gray-500 mt-2">
              This worker is currently offline and cannot be booked right now.
            </p>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-blue-100 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Book {worker.name}</h2>
              <p className="text-sm text-gray-500">
                {worker.category} · ₹{worker.hourlyRate}/hour
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Close
            </button>
          </div>

          {isSelfWorker ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-amber-950">
                यह आपकी अपनी Worker प्रोफ़ाइल है — आप अपनी ही प्रोफ़ाइल बुक नहीं कर सकते।
              </p>
              <Link
                href="/become-a-worker/dashboard"
                className="inline-flex items-center justify-center px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl"
              >
                Open Worker Dashboard →
              </Link>
            </div>
          ) : !authLoading && !user ? (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-5 text-center space-y-3">
              <Lock className="w-6 h-6 text-blue-600 mx-auto" />
              <p className="text-sm text-blue-900 font-medium">
                Please sign in with Google to confirm your booking and pay securely.
              </p>
              <Link
                href={`/login?redirect=/workers/${worker.id}?book=1`}
                className="inline-flex items-center justify-center px-6 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
              >
                Log In to Book
              </Link>
            </div>
          ) : (
            <form onSubmit={handleBookAndPay} className="space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Hours Needed (घंटे चुनें)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 2, 4, 8].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHours(h)}
                      className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                        hours === h
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={hours}
                    onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-3 py-2 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Booking Timing (कब चाहिए?)
                </label>
                <div className="grid grid-cols-2 gap-2.5 mb-2">
                  <button
                    type="button"
                    onClick={() => setScheduleType('INSTANT')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-1.5 ${
                      scheduleType === 'INSTANT'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-white border-gray-200 text-gray-700'
                    }`}
                  >
                    <Zap className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>⚡ तुरंत अभी (Instant)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('SCHEDULED')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-1.5 ${
                      scheduleType === 'SCHEDULED'
                        ? 'bg-blue-50 border-blue-500 text-blue-900'
                        : 'bg-white border-gray-200 text-gray-700'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>📅 कल / तय समय</span>
                  </button>
                </div>
                {scheduleType === 'SCHEDULED' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      min={getLocalIsoDate(0)}
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium"
                    />
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Work Description
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {presets.tags.map((tag) => (
                    <button
                      key={tag.en}
                      type="button"
                      onClick={() => setDescription(tag.hi)}
                      className="text-xs px-2.5 py-1 rounded-full bg-gray-100 hover:bg-blue-50 text-gray-700 border border-gray-200"
                    >
                      {tag.hi}
                    </button>
                  ))}
                </div>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={presets.placeholderHi}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-gray-700">
                    Work Address
                  </label>
                  <button
                    type="button"
                    onClick={detectLocation}
                    disabled={locating}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {locating ? 'Detecting GPS...' : coords ? 'GPS Attached' : 'Attach Current GPS'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Shop no, Street, Locality, City"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="bg-gray-50 rounded-xl p-4 flex items-center justify-between border border-gray-200">
                <div>
                  <span className="text-xs text-gray-500 block">Total Booking Amount</span>
                  <span className="text-xs text-gray-400">
                    ₹{worker.hourlyRate}/hr × {hours} hr(s)
                  </span>
                </div>
                <div className="flex items-center text-2xl font-bold text-gray-900">
                  <IndianRupee className="w-5 h-5" />
                  {totalAmount}
                </div>
              </div>

              <SafePaymentLockCard />

              <button
                type="submit"
                disabled={submitting || !worker.isOnline}
                className="w-full py-3.5 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl shadow-md transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing Payment...
                  </>
                ) : (
                  `Pay ₹${totalAmount} & Confirm Booking`
                )}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
