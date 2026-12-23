'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Clock, IndianRupee, KeyRound, Loader2, MapPin, Star, XCircle, AlertCircle, Radio } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { formatScheduleLabel } from '@/lib/categories-client';
import { RefundTrackerCard, type RefundStatusInfo } from '@/components/booking/RefundTrackerCard';
import { SupportButtons } from '@/components/booking/SupportButtons';

export default function JobDetailWebPage() {
  const params = useParams();
  const router = useRouter();
  const jobId = params?.id as string;
  const { user, loading: authLoading } = useAuth();
  const { lang } = useLang();

  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cancelling, setCancelling] = useState(false);

  // Rating state
  const [ratingVal, setRatingVal] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [expandingSearch, setExpandingSearch] = useState(false);
  const [expandInfoMsg, setExpandInfoMsg] = useState('');
  const [secrets, setSecrets] = useState<{ otp?: string | null; endOtp?: string | null } | null>(null);
  const [refundInfo, setRefundInfo] = useState<RefundStatusInfo | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?redirect=/jobs/${jobId}`);
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'jobs', jobId),
      (snap) => {
        if (snap.exists()) {
          setJob({ id: snap.id, ...snap.data() });
        } else {
          setError('Job not found.');
        }
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [jobId, user, authLoading, router]);

  useEffect(() => {
    if (!user || !job?.id) return;
    if (job.customerId !== user.uid) return;
    if (job.status === 'COMPLETED') return;
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch(`/api/jobs/${job.id}/secrets`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success) {
          setSecrets({ otp: json.otp || null, endOtp: json.endOtp || null });
          if (json.refundInfo) {
            setRefundInfo(json.refundInfo as RefundStatusInfo);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, job?.id, job?.customerId, job?.status, job?.paymentStatus]);

  // Live timer while job IN_PROGRESS
  useEffect(() => {
    if (job?.status !== 'IN_PROGRESS' || !job?.jobStartedAt) {
      setElapsedSec(0);
      return;
    }
    const startMs = job.jobStartedAt?.toDate
      ? job.jobStartedAt.toDate().getTime()
      : job.jobStartedAt?.seconds
      ? job.jobStartedAt.seconds * 1000
      : Date.now();

    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [job?.status, job?.jobStartedAt]);

  // Auto-expand Wave 1 (1km) -> Wave 2 (5km + District) after 45 seconds if still finding workers
  useEffect(() => {
    if (!job || !user || job.customerId !== user.uid) return;
    if (job.status !== 'FINDING_WORKERS' || job.dispatchWave !== 1) return;

    const timer = setTimeout(async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/mobile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'expandJobSearch', data: { jobId } }),
        });
        const json = await res.json();
        if (res.ok && json.success && json.notifiedCount > 0) {
          setExpandInfoMsg(
            lang === 'hi'
              ? `दायरा बढ़ाकर ${json.notifiedCount} अतिरिक्त कामगारों को अलर्ट भेजा गया है।`
              : `Search expanded automatically — alerted ${json.notifiedCount} more nearby worker(s).`
          );
        }
      } catch {
        // non-fatal auto-expand
      }
    }, 45000);

    return () => clearTimeout(timer);
  }, [job?.status, job?.dispatchWave, job?.customerId, user, jobId, lang]);

  const callMobileApi = async (action: string, data: any) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/mobile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, data }),
    });
    const json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error || 'Action failed');
    return json;
  };

  const handleCancel = async () => {
    if (!confirm('Are you sure you want to cancel this booking?')) return;
    setCancelling(true);
    setError('');
    try {
      await callMobileApi('cancelJobByCustomer', { jobId, reason: 'Cancelled by customer from WebApp' });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCancelling(false);
    }
  };

  const handleManualExpandSearch = async () => {
    setExpandingSearch(true);
    setError('');
    setExpandInfoMsg('');
    try {
      const json = await callMobileApi('expandJobSearch', { jobId, force: true });
      setExpandInfoMsg(
        lang === 'hi'
          ? json.notifiedCount > 0
            ? `नज़दीकी दायरा बढ़ाकर ${json.notifiedCount} कामगारों को फिर से अलर्ट भेजा गया!`
            : 'आसपास के उपलब्ध कामगारों को पहले ही अलर्ट भेजा जा चुका है।'
          : json.notifiedCount > 0
          ? `Expanded search — alerted ${json.notifiedCount} nearby worker(s)!`
          : 'Nearby matching workers have already been alerted.'
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setExpandingSearch(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-gray-50 pt-24 px-4 text-center">
        <p className="text-red-600 font-semibold">{error || 'Booking not found.'}</p>
        <Link href="/my-jobs" className="text-blue-600 text-sm hover:underline mt-3 inline-block">
          Back to My Bookings
        </Link>
      </div>
    );
  }

  const isCustomer = Boolean(user?.uid && user.uid === job.customerId);
  const isAssignedWorker = Boolean(
    user?.uid &&
      (job.workerIdAssigned === user.uid ||
        (Array.isArray(job.assignedWorkerIds) && job.assignedWorkerIds.includes(user.uid)))
  );
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const displayStartOtp = secrets?.otp || job.otp || null;
  const displayEndOtp = secrets?.endOtp || job.endOtp || null;
  const canCancel = isCustomer && !['OTP_VERIFIED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'DISPUTED'].includes(job.status);

  return (
    <div className="min-h-screen bg-gray-50 pt-20 pb-28 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl mx-auto space-y-5">
        <Link href="/my-jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
          <ArrowLeft className="w-4 h-4" /> My Bookings
        </Link>

        {error && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Assigned Worker Banner when worker lands on /jobs/[id] from notifications */}
        {!isCustomer && isAssignedWorker && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-900">
                👷 {lang === 'hi' ? 'आप इस काम के Assigned Worker हैं' : 'You are assigned to this job'}
              </p>
              <p className="text-xs text-emerald-700 mt-0.5">
                {lang === 'hi'
                  ? 'Google Maps नेविगेशन और Start/End OTP डालने के लिए Worker Dashboard खोलें।'
                  : 'Open Worker Dashboard for Google Maps navigation and Start/End OTP verification.'}
              </p>
            </div>
            <Link
              href="/become-a-worker/dashboard"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shrink-0 text-center"
            >
              {lang === 'hi' ? 'Worker डैशबोर्ड खोलें →' : 'Open Worker Dashboard →'}
            </Link>
          </div>
        )}

        {/* Header Status Card */}
        <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-mono text-gray-400">{job.jobNumber || job.id}</p>
              <h1 className="text-xl font-bold text-gray-900 mt-0.5">{job.category}</h1>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700">
              {job.status?.replace(/_/g, ' ')}
            </span>
          </div>

          <p className="text-sm text-gray-600">{job.description}</p>

          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 pt-2 border-t border-gray-100">
            <span
              className={`px-2.5 py-0.5 rounded-full font-semibold ${
                job.scheduleType === 'SCHEDULED'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {formatScheduleLabel(job, lang)}
            </span>
            <span className="flex items-center gap-1 font-bold text-gray-900">
              <IndianRupee className="w-3.5 h-3.5" /> {job.totalAmount || 0} ({job.paymentStatus || 'PENDING'})
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {job.estimatedHours || 1} hr(s)
            </span>
            {job.address && (
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-blue-600" /> {job.address}
              </span>
            )}
          </div>
        </div>

        {/* Live Geo-Search Status & Expand Control */}
        {isCustomer && ['FINDING_WORKERS', 'SEARCHING'].includes(job.status) && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
                {job.dispatchWave === 1
                  ? lang === 'hi'
                    ? '⚡ पहले 1 km के सबसे नज़दीकी वर्करों को अलर्ट भेजा गया है'
                    : '⚡ Alerting closest online workers (1 km priority)'
                  : lang === 'hi'
                  ? '📡 बढ़े हुए दायरे (3–5 km व क्षेत्र) में वर्कर खोजे जा रहे हैं'
                  : '📡 Searching expanded nearby area (3–5 km + District)'}
              </p>
              {expandInfoMsg && <p className="text-xs text-emerald-700 font-medium">{expandInfoMsg}</p>}
            </div>
            <button
              type="button"
              onClick={handleManualExpandSearch}
              disabled={expandingSearch}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shrink-0 disabled:opacity-50"
            >
              {expandingSearch
                ? lang === 'hi'
                  ? 'भेजा जा रहा है...'
                  : 'Alerting...'
                : lang === 'hi'
                ? 'दायरा बढ़ाएं / Re-Alert'
                : 'Expand Search'}
            </button>
          </div>
        )}

        {/* Live Timer */}
        {job.status === 'IN_PROGRESS' && (
          <div className="bg-indigo-600 text-white rounded-3xl p-6 text-center shadow-lg">
            <p className="text-xs uppercase tracking-wider text-indigo-100">Work in Progress</p>
            <p className="text-4xl font-mono font-bold mt-2">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </p>
            <p className="text-xs text-indigo-100 mt-2">Share the End OTP below only once the job is finished.</p>
          </div>
        )}

        {/* OTP Cards (Visible only to customer while active) */}
        {isCustomer && !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(job.status) && (displayStartOtp || displayEndOtp) && (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-semibold text-amber-800 flex items-center justify-center gap-1">
                <KeyRound className="w-3.5 h-3.5" /> Start Work OTP
              </p>
              <p className="text-2xl font-mono font-extrabold text-amber-950 tracking-widest mt-1">
                {displayStartOtp || '—'}
              </p>
              <p className="text-[11px] text-amber-700 mt-1">Share when worker arrives</p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-semibold text-emerald-800 flex items-center justify-center gap-1">
                <KeyRound className="w-3.5 h-3.5" /> End Work OTP
              </p>
              <p className="text-2xl font-mono font-extrabold text-emerald-950 tracking-widest mt-1">
                {displayEndOtp || '—'}
              </p>
              <p className="text-[11px] text-emerald-700 mt-1">Share when work is done</p>
            </div>
          </div>
        )}

        {/* Assigned Worker Info */}
        {(job.workerName || (Array.isArray(job.assignedWorkerIds) && job.assignedWorkerIds.length > 0)) && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500">
                {Number(job.requiredWorkers) > 1
                  ? `Assigned Workers (${Array.isArray(job.assignedWorkerIds) ? job.assignedWorkerIds.length : 0}/${job.requiredWorkers})`
                  : 'Assigned Worker'}
              </p>
              <p className="font-bold text-gray-900">
                {job.workerName || `${Array.isArray(job.assignedWorkerIds) ? job.assignedWorkerIds.length : 0} worker(s) assigned`}
              </p>
            </div>
            {job.workerIdAssigned && (
              <Link
                href={`/workers/${job.workerIdAssigned}`}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                View Profile
              </Link>
            )}
          </div>
        )}

        {/* Refund Status Tracker for Cancelled / Refunded Bookings */}
        {isCustomer && (
          <RefundTrackerCard
            jobStatus={job.status}
            paymentStatus={job.paymentStatus}
            totalAmount={job.totalAmount}
            refundInfo={refundInfo}
          />
        )}

        {/* Cancel Action */}
        {canCancel && (
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="w-full py-3 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold text-sm rounded-2xl flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            {cancelling ? 'Cancelling...' : 'Cancel Booking'}
          </button>
        )}

        {/* Rate Counterparty (Customer -> Worker OR Worker -> Customer) */}
        {job.status === 'COMPLETED' &&
          ((isCustomer && job.customerRating) || (!isCustomer && isAssignedWorker && job.workerRating)) && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-900">
                ✓ {isCustomer ? 'Rating Submitted · वर्कर रेटिंग सबमिट हो गई' : 'Rating Submitted · ग्राहक रेटिंग सबमिट हो गई'}
              </p>
              <p className="text-xs text-emerald-700 mt-0.5">
                {isCustomer
                  ? `आपने वर्कर को ${job.customerRating}/5 स्टार रेटिंग दी है।`
                  : `आपने ग्राहक को ${job.workerRating}/5 स्टार रेटिंग दी है।`}
              </p>
            </div>
            <div className="flex items-center gap-0.5 shrink-0 bg-white px-3 py-1.5 rounded-xl border border-emerald-200">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-4 h-4 ${
                    n <= (isCustomer ? Number(job.customerRating) : Number(job.workerRating))
                      ? 'text-yellow-400 fill-yellow-400'
                      : 'text-gray-300'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {((isCustomer && !job.customerRating) || (!isCustomer && isAssignedWorker && !job.workerRating)) &&
          job.status === 'COMPLETED' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingRating(true);
              setError('');
              try {
                await callMobileApi('rateJob', {
                  jobId,
                  rating: ratingVal,
                  review: reviewText.trim(),
                  ratedBy: isCustomer ? 'customer' : 'worker',
                });
              } catch (err: any) {
                setError(err.message);
              } finally {
                setSubmittingRating(false);
              }
            }}
            className="bg-white rounded-3xl border border-amber-200 shadow-xs p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-gray-900">
                {isCustomer ? 'Rate Worker · वर्कर को रेटिंग दें' : 'Rate Customer · ग्राहक को रेटिंग दें'}
              </h2>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                {ratingVal}/5 ★
              </span>
            </div>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRatingVal(n)}
                  aria-label={`Rate ${n} star`}
                  className={`p-2.5 rounded-xl border transition-colors ${
                    n <= ratingVal
                      ? 'border-amber-300 bg-amber-50'
                      : 'border-gray-200 hover:border-yellow-400'
                  }`}
                >
                  <Star className={`w-6 h-6 ${n <= ratingVal ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                </button>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              rows={2}
              placeholder="Write a quick review / अपना अनुभव लिखें (optional)..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={submittingRating}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm disabled:opacity-50"
            >
              {submittingRating ? 'Submitting... / सबमिट हो रहा है...' : 'Submit Rating · रेटिंग सबमिट करें'}
            </button>
          </form>
        )}

        {/* Direct Call & WhatsApp Support */}
        <SupportButtons jobId={job.jobNumber || job.id} />
      </div>
    </div>
  );
}
