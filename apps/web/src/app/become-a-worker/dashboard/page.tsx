'use client';

import { Suspense, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { fetchActiveCategoriesClient, formatScheduleLabel, type WebCategory } from '@/lib/categories-client';
import { enableWebPushForUser, syncWebPushIfGranted } from '@/lib/web-push';
import { db } from '@/lib/firebase';
import {
  doc,
  getDoc,
  updateDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  DEFAULT_MATCH_SETTINGS,
  calcDistanceKm,
  categoriesMatch,
  estimateEtaMinutes,
  formatDistanceLabel,
  haversineMeters,
  normalizeMatchSettings,
  parseLatLng,
  shouldPublishGpsUpdate,
} from '@/lib/geo-utils';
import {
  Power,
  MapPin,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Phone,
  Briefcase,
  IndianRupee,
  Navigation,
  KeyRound,
  Wallet,
  ArrowDownToLine,
  Bell,
  ShieldAlert,
  LogOut,
  ExternalLink,
  Star,
  EyeOff,
} from 'lucide-react';
import { geohashForLocation } from 'geofire-common';

const APPROVED_WORKER_STATUSES = ['ACTIVE', 'APPROVED', 'VERIFIED'];
const HIDDEN_JOBS_STORAGE_KEY = 'instantatoz_hidden_jobs_v1';
const HIDDEN_JOB_TTL_MS = 24 * 60 * 60 * 1000;

function readActiveHiddenJobs(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(HIDDEN_JOBS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    let changed = false;
    for (const [id, expiresAt] of Object.entries(parsed)) {
      const ts = Number(expiresAt);
      if (Number.isFinite(ts) && ts > now) {
        cleaned[id] = ts;
      } else {
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(HIDDEN_JOBS_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return {};
  }
}

interface WalletSummary {
  commissionPercent?: number;
  grossEarnings?: number;
  totalCommissionDeducted?: number;
  totalEarnings: number;
  totalWithdrawn: number;
  pendingWithdrawals: number;
  currentBalance: number;
  payoutDetails?: {
    payoutMethod?: 'UPI' | 'BANK';
    upiId?: string | null;
    accountHolderName?: string | null;
    bankAccountNumber?: string | null;
    ifscCode?: string | null;
  } | null;
  history: Array<{
    id: string;
    type: 'EARNING' | 'WITHDRAWAL';
    jobId?: string;
    grossAmount?: number;
    commissionAmount?: number;
    commissionPercent?: number;
    amount: number;
    date: string;
    status: string;
    payoutReference?: string | null;
    notes?: string | null;
    payoutDestination?: string | null;
  }>;
}

function getMillis(value: any): number {
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatDuration(startedAtMs: number, nowMs: number): string {
  if (!startedAtMs || nowMs <= startedAtMs) return '00:00:00';
  const totalSec = Math.floor((nowMs - startedAtMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatRupees(val: number | undefined | null): string {
  const num = Number(val) || 0;
  const rounded = Math.round(num * 100) / 100;
  return rounded.toLocaleString('en-IN', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatJobAddress(job: any, fallback = 'Address shared with worker'): string {
  if (!job) return fallback;
  if (typeof job.addressString === 'string' && job.addressString.trim()) return job.addressString;
  if (typeof job.address === 'string' && job.address.trim()) return job.address;
  if (typeof job.address === 'object' && job.address) {
    const parts = [job.address.locality, job.address.tehsil, job.address.district].filter(Boolean);
    if (parts.length > 0) return parts.join(', ');
  }
  if (typeof job.location?.address === 'string' && job.location.address.trim()) {
    return job.location.address;
  }
  return fallback;
}

function getCustomerGoogleMapsUrl(job: any): string {
  const lat = Number(job?.location?.latitude ?? job?.location?.lat ?? 0);
  const lng = Number(job?.location?.longitude ?? job?.location?.lng ?? 0);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  }
  const addr = formatJobAddress(job, '');
  if (addr) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}&travelmode=driving`;
  }
  return 'https://www.google.com/maps';
}

function getCurrentBrowserCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.message || 'Location permission is required to go online.')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

function playNewJobAlertChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // Audio playback can be blocked before interaction; fail silently
  }
}

function WorkerDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const { user, loading: authLoading } = useAuth();
  const { lang, t } = useLang();

  const [worker, setWorker] = useState<any>(null);
  const [dashTab, setDashTab] = useState<'jobs' | 'active' | 'wallet'>('jobs');
  const [notifPerm, setNotifPerm] = useState<'granted' | 'denied' | 'default' | 'unsupported'>('default');
  const [enablingPush, setEnablingPush] = useState(false);
  const [editingCategories, setEditingCategories] = useState(false);
  const [allPlatformCategories, setAllPlatformCategories] = useState<WebCategory[]>([]);
  const [selectedCatsDraft, setSelectedCatsDraft] = useState<string[]>([]);
  const [savingCats, setSavingCats] = useState(false);
  const initialJobsSnapshotRef = useRef(true);
  const seenExternalJobIdsRef = useRef<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [lastLocation, setLastLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsSettings, setGpsSettings] = useState({
    minMeters: DEFAULT_MATCH_SETTINGS.gpsThrottleMeters,
    minIntervalMs: DEFAULT_MATCH_SETTINGS.gpsThrottleSeconds * 1000,
  });
  const watchIdRef = useRef<number | null>(null);
  const lastWrittenLocRef = useRef<{ lat: number; lng: number; writtenAtMs: number } | null>(null);

  // Jobs, assignments & wallet state
  const [activeAssignment, setActiveAssignment] = useState<any>(null);
  const [activeJob, setActiveJob] = useState<any>(null);
  const [activeJobPhone, setActiveJobPhone] = useState<string | null>(null);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [hiddenJobsMap, setHiddenJobsMap] = useState<Record<string, number>>({});
  const [categoryFilterMode, setCategoryFilterMode] = useState<'matching' | 'all'>('matching');
  const [pendingRatingJobs, setPendingRatingJobs] = useState<any[]>([]);
  const [rateStarsByJob, setRateStarsByJob] = useState<Record<string, number>>({});
  const [rateCommentByJob, setRateCommentByJob] = useState<Record<string, string>>({});
  const [ratingSubmittingId, setRatingSubmittingId] = useState<string | null>(null);
  const [wallet, setWallet] = useState<WalletSummary>({
    commissionPercent: 10,
    grossEarnings: 0,
    totalCommissionDeducted: 0,
    totalEarnings: 0,
    totalWithdrawn: 0,
    pendingWithdrawals: 0,
    currentBalance: 0,
    history: [],
  });
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [showWalletHistory, setShowWalletHistory] = useState(false);
  const [payoutMethodInput, setPayoutMethodInput] = useState<'UPI' | 'BANK'>('UPI');
  const [upiInput, setUpiInput] = useState('');
  const [accountHolderInput, setAccountHolderInput] = useState('');
  const [bankAccountInput, setBankAccountInput] = useState('');
  const [ifscInput, setIfscInput] = useState('');
  const [editingPayout, setEditingPayout] = useState(false);

  // Action states
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [startOtpInput, setStartOtpInput] = useState('');
  const [endOtpInput, setEndOtpInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const callMobileApi = useCallback(
    async (action: string, data: Record<string, any> = {}) => {
      if (!user) throw new Error('Authentication required');
      const token = await user.getIdToken();
      const res = await fetch('/api/mobile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, data }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Request failed (${action})`);
      }
      return json;
    },
    [user]
  );

  const loadWallet = useCallback(async () => {
    if (!user) return;
    try {
      const json = await callMobileApi('getWorkerWallet');
      setWallet({
        commissionPercent:
          json.commissionPercent !== undefined ? Number(json.commissionPercent) : 10,
        grossEarnings: Number(json.grossEarnings) || 0,
        totalCommissionDeducted: Number(json.totalCommissionDeducted) || 0,
        totalEarnings: Number(json.totalEarnings) || 0,
        totalWithdrawn: Number(json.totalWithdrawn) || 0,
        pendingWithdrawals: Number(json.pendingWithdrawals) || 0,
        currentBalance: Number(json.currentBalance) || 0,
        payoutDetails: json.payoutDetails || null,
        history: Array.isArray(json.history) ? json.history : [],
      });
      if (json.payoutDetails) {
        const pd = json.payoutDetails;
        setPayoutMethodInput(pd.payoutMethod === 'BANK' ? 'BANK' : 'UPI');
        if (pd.upiId) setUpiInput(pd.upiId);
        if (pd.accountHolderName) setAccountHolderInput(pd.accountHolderName);
        if (pd.bankAccountNumber) setBankAccountInput(pd.bankAccountNumber);
        if (pd.ifscCode) setIfscInput(pd.ifscCode);
      }
    } catch (err) {
      console.warn('Could not load worker wallet:', err);
    }
  }, [user, callMobileApi]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const updateLocationInDb = useCallback(
    async (lat: number, lng: number) => {
      if (!user) return;
      const nowMs = Date.now();
      const allowed = shouldPublishGpsUpdate(lastWrittenLocRef.current, { lat, lng }, nowMs, {
        minMeters: gpsSettings.minMeters,
        minIntervalMs: gpsSettings.minIntervalMs,
        heartbeatMs: 300_000,
      });
      if (!allowed) {
        setLastLocation((prev) =>
          !prev || haversineMeters(prev.lat, prev.lng, lat, lng) >= 25 ? { lat, lng } : prev
        );
        return;
      }

      try {
        const geohash = geohashForLocation([lat, lng]);
        await updateDoc(doc(db, 'workers', user.uid), {
          liveLocation: {
            lat,
            lng,
            latitude: lat,
            longitude: lng,
            geohash,
            updatedAt: serverTimestamp(),
            lastUpdated: serverTimestamp(),
          },
          geohash,
          updatedAt: serverTimestamp(),
        });
        lastWrittenLocRef.current = { lat, lng, writtenAtMs: nowMs };
        setLastLocation({ lat, lng });
      } catch (err) {
        console.error('Error updating location:', err);
      }
    },
    [user, gpsSettings.minMeters, gpsSettings.minIntervalMs]
  );

  const handleToggleOnline = useCallback(
    async (forceState?: boolean) => {
      if (!user || !worker) return;
      setIsUpdating(true);
      setError('');

      const newState = forceState !== undefined ? forceState : !worker.isOnline;

      try {
        let coords: { lat: number; lng: number } | undefined;
        if (newState) {
          coords = await getCurrentBrowserCoords();
          setLastLocation(coords);
        }

        await callMobileApi('updateWorkerOnlineStatus', {
          isOnline: newState,
          location: coords ? { lat: coords.lat, lng: coords.lng } : undefined,
        });

        if (newState && coords) {
          lastWrittenLocRef.current = { lat: coords.lat, lng: coords.lng, writtenAtMs: Date.now() };
        } else if (!newState) {
          lastWrittenLocRef.current = null;
        }

        setWorker((prev: any) =>
          prev ? { ...prev, isOnline: newState, status: newState ? 'ONLINE' : 'OFFLINE' } : prev
        );
      } catch (err: any) {
        setError(err?.message || 'Failed to update status.');
      } finally {
        setIsUpdating(false);
      }
    },
    [user, worker, callMobileApi]
  );

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    if (watchIdRef.current !== null) return;

    const id = navigator.geolocation.watchPosition(
      (position) => {
        updateLocationInDb(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        setError('Location warning: ' + err.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 10000,
      }
    );
    watchIdRef.current = id;
  }, [updateLocationInDb]);

  // Load Admin GPS throttle settings once per session
  useEffect(() => {
    getDoc(doc(db, 'platformConfig', 'main'))
      .then((snap) => {
        if (snap.exists()) {
          const cfg = normalizeMatchSettings(snap.data());
          setGpsSettings({
            minMeters: cfg.gpsThrottleMeters,
            minIntervalMs: cfg.gpsThrottleSeconds * 1000,
          });
        }
      })
      .catch(() => {});
  }, []);

  // Auth & live worker profile subscription
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login?redirect=/become-a-worker/dashboard');
      return;
    }

    const unsubWorker = onSnapshot(
      doc(db, 'workers', user.uid),
      (snap) => {
        if (!snap.exists()) {
          router.push('/become-a-worker/register');
          return;
        }
        const data = snap.data();
        if (!APPROVED_WORKER_STATUSES.includes(data.verificationStatus)) {
          router.push('/become-a-worker/status');
          return;
        }
        setWorker({ id: snap.id, ...data });
        setLoading(false);

        if (data.isOnline) {
          startTracking();
        } else {
          stopTracking();
        }
      },
      (err) => {
        console.error('Worker snapshot error:', err);
        setError('Failed to load worker profile.');
        setLoading(false);
      }
    );

    loadWallet();

    return () => {
      unsubWorker();
      stopTracking();
    };
  }, [user, authLoading, router, startTracking, stopTracking, loadWallet]);

  // Listen to worker's active assignment
  useEffect(() => {
    if (!user?.uid) return;
    const assignQuery = query(
      collection(db, 'job_assignments'),
      where('workerId', '==', user.uid),
      where('status', 'in', ['ASSIGNED', 'IN_PROGRESS']),
      limit(1)
    );

    const unsub = onSnapshot(
      assignQuery,
      (snap) => {
        if (snap.empty) {
          setActiveAssignment(null);
        } else {
          const d = snap.docs[0];
          setActiveAssignment({ id: d.id, ...d.data() });
        }
      },
      (err) => {
        console.warn('Assignment listener error:', err);
      }
    );

    return () => unsub();
  }, [user?.uid]);

  // Listen to active job document (from activeAssignment or worker.activeJobId)
  const resolvedActiveJobId = activeAssignment?.jobId || worker?.activeJobId || null;
  useEffect(() => {
    if (!resolvedActiveJobId) {
      setActiveJob(null);
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'jobs', resolvedActiveJobId),
      (snap) => {
        if (!snap.exists()) {
          setActiveJob(null);
          return;
        }
        const jobData = snap.data();
        if (['COMPLETED', 'CANCELLED'].includes(jobData.status) && !activeAssignment) {
          setActiveJob(null);
          return;
        }
        setActiveJob({ id: snap.id, ...jobData });
      },
      (err) => {
        console.warn('Active job listener error:', err);
      }
    );

    return () => unsub();
  }, [resolvedActiveJobId, activeAssignment]);

  // Fetch customerPhone securely from /api/jobs/[id]/secrets for the assigned worker
  useEffect(() => {
    if (!user || !resolvedActiveJobId || !activeJob) {
      setActiveJobPhone(null);
      return;
    }
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch(`/api/jobs/${resolvedActiveJobId}/secrets`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success) {
          setActiveJobPhone(json.customerPhone || null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, resolvedActiveJobId, activeJob?.id]);

  // Listen to completed jobs assigned to this worker where customer rating is still pending
  useEffect(() => {
    if (!user?.uid) {
      setPendingRatingJobs([]);
      return;
    }

    const completedQuery = query(
      collection(db, 'jobs'),
      where('assignedWorkerIds', 'array-contains', user.uid),
      limit(25)
    );

    const unsub = onSnapshot(
      completedQuery,
      (snap) => {
        const unrated = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((j: any) => j.status === 'COMPLETED' && !j.workerRating)
          .sort(
            (a: any, b: any) =>
              getMillis(b.completedAt || b.createdAt) - getMillis(a.completedAt || a.createdAt)
          );
        setPendingRatingJobs(unrated);
      },
      (err) => {
        console.warn('Completed rating listener error:', err);
      }
    );

    return () => unsub();
  }, [user?.uid]);

  // Sync ?tab=jobs|active|wallet URL query when clicked from top or bottom nav
  useEffect(() => {
    if (tabParam === 'jobs' || tabParam === 'active' || tabParam === 'wallet') {
      setDashTab(tabParam);
    }
  }, [tabParam]);

  // Keep Web Push subscription synced for instant job alerts
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      return;
    }
    setNotifPerm(Notification.permission as any);
    if (user?.uid && Notification.permission === 'granted') {
      syncWebPushIfGranted(user.uid);
    }
  }, [user?.uid]);

  // Listen to open / finding jobs feed (include own posts marked clearly, exclude already-joined)
  useEffect(() => {
    if (!user?.uid) return;
    const jobsQuery = query(
      collection(db, 'jobs'),
      where('status', 'in', ['FINDING_WORKERS', 'SEARCHING', 'WORKER_ASSIGNED']),
      limit(50)
    );

    const unsub = onSnapshot(
      jobsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((j: any) => {
            const assigned: string[] = Array.isArray(j.assignedWorkerIds) ? j.assignedWorkerIds : [];
            if (assigned.includes(user.uid)) return false;
            const required = Number(j.requiredWorkers) || 1;
            const refunded = Number(j.refundedAllocations) || 0;
            return assigned.length + refunded < required;
          })
          .map((j: any) => ({
            ...j,
            _isOwnPost: j.customerId === user.uid,
          }))
          .sort((a: any, b: any) => getMillis(b.createdAt) - getMillis(a.createdAt));

        // Alert worker immediately when a new external customer job arrives while online
        if (initialJobsSnapshotRef.current) {
          list.forEach((j: any) => {
            if (!j._isOwnPost) seenExternalJobIdsRef.current.add(j.id);
          });
          initialJobsSnapshotRef.current = false;
        } else {
          for (const j of list) {
            if (!j._isOwnPost && !seenExternalJobIdsRef.current.has(j.id)) {
              seenExternalJobIdsRef.current.add(j.id);
              const workerSkillsArr = [
                worker?.category,
                ...(Array.isArray(worker?.categories) ? worker.categories : []),
                ...(Array.isArray(worker?.skills) ? worker.skills : []),
              ]
                .map((s: any) => String(s || '').trim())
                .filter(Boolean);
              const matchesRelevantWork =
                workerSkillsArr.length === 0 ||
                workerSkillsArr.some((wc: string) => categoriesMatch(wc, j.category));

              if (worker?.isOnline && worker?.status !== 'BUSY' && matchesRelevantWork) {
                playNewJobAlertChime();
                setSuccessMsg(
                  t(
                    `New ${j.category || 'work'} request arrived! Check Available Jobs below.`,
                    `नया ${j.category || 'काम'} आया है! नीचे उपलब्ध काम में देखें।`
                  )
                );
              }
            }
          }
        }

        setAvailableJobs(list);
      },
      (err) => {
        console.warn('Available jobs listener error:', err);
      }
    );

    return () => unsub();
  }, [user?.uid, worker?.isOnline, worker?.status, t]);

  // Live timer tick when job is IN_PROGRESS
  const isJobInProgress =
    activeAssignment?.status === 'IN_PROGRESS' || activeJob?.status === 'IN_PROGRESS';
  useEffect(() => {
    if (!isJobInProgress) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isJobInProgress]);

  const workerCategoriesList = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (val: any) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      out.push(clean);
    };
    if (worker?.category) add(worker.category);
    if (Array.isArray(worker?.categories)) worker.categories.forEach(add);
    if (Array.isArray(worker?.skills)) worker.skills.forEach(add);
    return out;
  }, [worker]);

  const workerCategories = useMemo(
    () => new Set(workerCategoriesList.map((s) => s.toLowerCase())),
    [workerCategoriesList]
  );

  useEffect(() => {
    fetchActiveCategoriesClient().then(setAllPlatformCategories).catch(() => {});
  }, []);

  useEffect(() => {
    if (workerCategoriesList.length > 0 && !editingCategories) {
      setSelectedCatsDraft(workerCategoriesList);
    }
  }, [workerCategoriesList, editingCategories]);

  const handleSaveWorkerCategories = async () => {
    if (selectedCatsDraft.length === 0) {
      setError(t('Select at least one work category.', 'कम से कम एक काम की श्रेणी चुनें।'));
      return;
    }
    setSavingCats(true);
    setError('');
    setSuccessMsg('');
    try {
      const primary = worker?.category && selectedCatsDraft.some((c) => c.toLowerCase() === String(worker.category).toLowerCase())
        ? worker.category
        : selectedCatsDraft[0];
      await callMobileApi('updateWorkerCategories', {
        category: primary,
        categories: selectedCatsDraft,
      });
      setWorker((prev: any) =>
        prev ? { ...prev, category: primary, categories: selectedCatsDraft, skills: selectedCatsDraft } : prev
      );
      setEditingCategories(false);
      setSuccessMsg(
        t('Work categories updated! Matching jobs & alerts are now synced.', 'आपकी काम की श्रेणियाँ अपडेट हो गईं! अब इन्हीं के अनुसार काम व नोटिफिकेशन मिलेंगे।')
      );
    } catch (err: any) {
      setError(err?.message || 'Could not update categories.');
    } finally {
      setSavingCats(false);
    }
  };

  useEffect(() => {
    setHiddenJobsMap(readActiveHiddenJobs());
  }, []);

  const hideOpenJob = useCallback((jobId: string) => {
    setHiddenJobsMap((prev) => {
      const now = Date.now();
      const next: Record<string, number> = {};
      for (const [id, exp] of Object.entries(prev)) {
        if (exp > now) next[id] = exp;
      }
      next[jobId] = now + HIDDEN_JOB_TTL_MS;
      try {
        localStorage.setItem(HIDDEN_JOBS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      return next;
    });
  }, []);

  const resetHiddenJobs = useCallback(() => {
    setHiddenJobsMap({});
    try {
      localStorage.removeItem(HIDDEN_JOBS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const workerCoords = useMemo(
    () => lastLocation || parseLatLng(worker?.liveLocation),
    [lastLocation, worker?.liveLocation]
  );

  const displayedAvailableJobs = useMemo(() => {
    const baseList =
      categoryFilterMode === 'all' || workerCategories.size === 0
        ? availableJobs
        : availableJobs.filter((j) =>
            Array.from(workerCategories).some((wc) => categoriesMatch(wc, j.category))
          );

    const enriched = baseList.map((j) => {
      const jCoords = parseLatLng(j.location || j);
      const distanceKm =
        workerCoords && jCoords ? calcDistanceKm(workerCoords.lat, workerCoords.lng, jCoords.lat, jCoords.lng) : null;
      const matchesSkills =
        workerCategories.size === 0 ||
        Array.from(workerCategories).some((wc) => categoriesMatch(wc, j.category));
      return {
        ...j,
        _distanceKm: distanceKm,
        _etaMinutes: distanceKm !== null ? estimateEtaMinutes(distanceKm) : null,
        _matchesSkills: matchesSkills,
      };
    });

    const visibleList = enriched.filter((j) => {
      if (j._isOwnPost) return true;
      const exp = hiddenJobsMap[j.id];
      return !(exp && exp > Date.now());
    });

    visibleList.sort((a, b) => {
      if (a._distanceKm !== null && b._distanceKm !== null) {
        if (Math.abs(a._distanceKm - b._distanceKm) >= 0.2) return a._distanceKm - b._distanceKm;
      } else if (a._distanceKm !== null) {
        return -1;
      } else if (b._distanceKm !== null) {
        return 1;
      }
      return getMillis(b.createdAt) - getMillis(a.createdAt);
    });

    return visibleList;
  }, [availableJobs, categoryFilterMode, workerCategories, workerCoords, hiddenJobsMap]);

  const hiddenOpenJobsCount = useMemo(() => {
    const now = Date.now();
    return availableJobs.filter((j) => {
      if (j._isOwnPost) return false;
      const exp = hiddenJobsMap[j.id];
      return Boolean(exp && exp > now);
    }).length;
  }, [availableJobs, hiddenJobsMap]);

  const handleAcceptJob = async (job: any) => {
    if (!worker || !job?.id) return;
    if (job._isOwnPost || job.customerId === user?.uid) {
      setError(
        t(
          'You posted this job as a Customer, so you cannot accept your own request.',
          'यह काम आपने खुद Customer के तौर पर पोस्ट किया है — आप इसे खुद Accept नहीं कर सकते।'
        )
      );
      return;
    }
    setBusyAction(`accept_${job.id}`);
    setError('');
    setSuccessMsg('');
    try {
      await callMobileApi('acceptJob', {
        jobId: job.id,
        workerName: worker.name || user?.displayName || 'Worker',
      });
      setDashTab('active');
      setSuccessMsg(
        t(
          'Job accepted! Redirecting to Google Maps for customer location — return here once you arrive.',
          'जॉब स्वीकार हो गई! अब ग्राहक की लोकेशन के लिए Google Maps खुल रहा है — पहुँचने पर यहाँ वापस आएँ।'
        )
      );
      const mapsUrl = getCustomerGoogleMapsUrl(job);
      window.open(mapsUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setError(err?.message || 'Could not accept job.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleaseAssignment = async (jobId: string, isSelfBooked: boolean) => {
    const confirmText = isSelfBooked
      ? t(
          'Release this self-booked job so your Worker account becomes free again?',
          'क्या आप अपनी ही पोस्ट की हुई इस बुकिंग से बाहर निकलना चाहते हैं ताकि आपको दूसरे काम व नोटिफिकेशन मिल सकें?'
        )
      : t(
          'Cancel this assignment before starting work? Another nearby worker will be notified.',
          'क्या आप काम शुरू करने से पहले यह काम छोड़ना चाहते हैं? पास के दूसरे कामगार को भेजा जाएगा।'
        );
    if (!confirm(confirmText)) return;

    setBusyAction('release_job');
    setError('');
    setSuccessMsg('');
    try {
      const res = await callMobileApi('cancelWorkerAssignment', {
        jobId,
        reason: isSelfBooked ? 'Self-booked test assignment released' : 'Worker cancelled before start',
      });
      setDashTab('jobs');
      setSuccessMsg(
        res.releasedSelfBooking
          ? t(
              'Released self-booked job! You are free now and can receive real customer job alerts.',
              'आप खुद की बुकिंग से बाहर निकल आए हैं! अब आप ONLINE होकर नए ग्राहकों के काम व नोटिफिकेशन पा सकते हैं।'
            )
          : t('Assignment released successfully.', 'काम सफलतापूर्वक छोड़ दिया गया।')
      );
    } catch (err: any) {
      setError(err?.message || 'Could not release assignment.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnableJobPush = async () => {
    if (!user?.uid) return;
    setEnablingPush(true);
    setError('');
    try {
      const res = await enableWebPushForUser(user.uid);
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotifPerm(Notification.permission as any);
      }
      if (res.enabled) {
        setSuccessMsg(
          t('Push job alerts enabled on this device!', 'इस डिवाइस पर नए काम के नोटिफिकेशन चालू हो गए हैं!')
        );
      } else if (res.reason) {
        setError(res.reason);
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const handleMarkArrived = async () => {
    if (!activeJob?.id) return;
    setBusyAction('arrived');
    setError('');
    setSuccessMsg('');
    try {
      await callMobileApi('markWorkerArrived', { jobId: activeJob.id });
      setSuccessMsg('Customer notified that you have arrived. Ask Customer for Start Work OTP.');
    } catch (err: any) {
      setError(err?.message || 'Could not update arrival status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyStartOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob?.id || !startOtpInput.trim()) return;
    setBusyAction('start_otp');
    setError('');
    setSuccessMsg('');
    try {
      await callMobileApi('verifyStartOtp', {
        jobId: activeJob.id,
        otp: startOtpInput.trim(),
      });
      setStartOtpInput('');
      setSuccessMsg('Start OTP verified! Live work timer has started.');
    } catch (err: any) {
      setError(err?.message || 'Invalid Start OTP.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRateCustomer = async (job: any) => {
    if (!job?.id) return;
    const stars = rateStarsByJob[job.id] ?? 5;
    const review = (rateCommentByJob[job.id] || '').trim();
    setRatingSubmittingId(job.id);
    setError('');
    setSuccessMsg('');
    try {
      await callMobileApi('rateJob', {
        jobId: job.id,
        rating: stars,
        review,
        ratedBy: 'worker',
      });
      setRateCommentByJob((prev) => {
        const next = { ...prev };
        delete next[job.id];
        return next;
      });
      setSuccessMsg(
        t(
          `Customer rated ${stars}/5 ★! Thank you for your feedback.`,
          `ग्राहक को ${stars}/5 ★ रेटिंग सबमिट हो गई! धन्यवाद।`
        )
      );
    } catch (err: any) {
      setError(err?.message || t('Failed to submit rating.', 'रेटिंग सबमिट करने में समस्या आई।'));
    } finally {
      setRatingSubmittingId(null);
    }
  };

  const handleVerifyEndOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob?.id || !endOtpInput.trim()) return;
    setBusyAction('end_otp');
    setError('');
    setSuccessMsg('');
    try {
      const res = await callMobileApi('verifyEndOtp', {
        jobId: activeJob.id,
        endOtp: endOtpInput.trim(),
      });
      setEndOtpInput('');
      await loadWallet();
      const commPct = res.commissionPercent ?? wallet.commissionPercent ?? 10;
      const netStr = res.netAmount !== undefined ? `₹${formatRupees(Number(res.netAmount))}` : '';
      const commStr =
        Number(res.commissionAmount) > 0
          ? ` (₹${formatRupees(Number(res.commissionAmount))} · ${commPct}% commission deducted)`
          : '';
      setSuccessMsg(
        t(
          `Work completed in ${res.totalMinutes || 1} minute(s)! ${netStr ? `${netStr} net credited to your wallet${commStr}. Please rate your customer below.` : 'Earnings added to your wallet.'}`,
          `काम ${res.totalMinutes || 1} मिनट में पूरा हुआ! ${netStr ? `${commPct}% कमीशन कटने के बाद ₹${formatRupees(Number(res.netAmount))} आपके वॉलेट में जुड़ गए हैं। कृपया नीचे ग्राहक को रेटिंग दें।` : 'कमाई वॉलेट में जुड़ गई।'}`
        )
      );
    } catch (err: any) {
      setError(err?.message || 'Invalid End OTP.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePayoutDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('payout_details');
    setError('');
    setSuccessMsg('');
    try {
      const res = await callMobileApi('updateWorkerPayoutDetails', {
        payoutMethod: payoutMethodInput,
        upiId: upiInput.trim(),
        accountHolderName: accountHolderInput.trim(),
        bankAccountNumber: bankAccountInput.trim(),
        ifscCode: ifscInput.trim().toUpperCase(),
      });
      setWallet((prev) => ({ ...prev, payoutDetails: res.payoutDetails }));
      setEditingPayout(false);
      setSuccessMsg(
        t('Payout details saved! Withdrawals will be transferred here.', 'पेआउट विवरण सेव हो गया! पैसे यहीं भेजे जाएंगे।')
      );
    } catch (err: any) {
      setError(err?.message || 'Could not save payout details.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = withdrawAmount.trim() ? Number(withdrawAmount) : wallet.currentBalance;
    if (!amt || amt < 100) {
      setError(t('Minimum withdrawal amount is ₹100.', 'न्यूनतम निकासी राशि ₹100 है।'));
      return;
    }
    const hasSavedPayout = Boolean(
      wallet.payoutDetails?.upiId ||
        (wallet.payoutDetails?.bankAccountNumber && wallet.payoutDetails?.ifscCode)
    );
    if (!hasSavedPayout) {
      setEditingPayout(true);
      setError(t('Please save your UPI ID or Bank Account first.', 'निकासी के लिए पहले अपना UPI ID या बैंक खाता सेव करें।'));
      return;
    }
    setBusyAction('withdraw');
    setError('');
    setSuccessMsg('');
    try {
      await callMobileApi('requestWithdrawal', { amount: amt });
      setWithdrawAmount('');
      await loadWallet();
      setSuccessMsg(
        t(
          `Withdrawal request for ₹${amt} submitted! Admin will transfer to your UPI/Bank shortly.`,
          `₹${amt} निकासी का अनुरोध भेज दिया गया है! एडमिन जल्द आपके UPI/बैंक में पैसे भेजेंगे।`
        )
      );
    } catch (err: any) {
      setError(err?.message || 'Withdrawal request failed.');
    } finally {
      setBusyAction(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const startedAtMs = getMillis(
    activeAssignment?.startedAt || activeJob?.jobStartedAt || activeJob?.startedAt
  );
  const assignedCount = Array.isArray(activeJob?.assignedWorkerIds)
    ? activeJob.assignedWorkerIds.length
    : activeJob?.workerIdAssigned
      ? 1
      : 0;
  const requiredWorkers = Number(activeJob?.requiredWorkers) || 1;
  const slotsReady = assignedCount + (Number(activeJob?.refundedAllocations) || 0) >= requiredWorkers;
  const isSelfBookedActive = Boolean(activeJob && user?.uid && activeJob.customerId === user.uid);

  return (
    <div className="min-h-screen bg-slate-50 pt-16 pb-10 px-3 sm:px-5">
      <div className="max-w-2xl mx-auto space-y-4 mt-2">
        {/* Compact Worker Status Header */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 font-plus-jakarta truncate">
                {t('Worker Panel', 'Worker डैशबोर्ड')}
              </h1>
              <p className="text-gray-500 font-mono text-xs truncate">
                {worker?.workerNumber} • {workerCategoriesList.join(', ') || worker?.category || 'General Worker'}
              </p>
              {worker?.isOnline && (
                <p className="text-[11px] text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {workerCoords
                    ? t(`GPS Live · smart ${gpsSettings.minMeters}m sync`, `GPS चालू · ${gpsSettings.minMeters}m स्मार्ट सिंक`)
                    : t('Syncing GPS...', 'GPS चालू हो रहा है...')}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleToggleOnline()}
                disabled={isUpdating}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition-colors ${
                  worker?.isOnline
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-gray-500 hover:bg-gray-600'
                } disabled:opacity-60`}
              >
                {isUpdating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Power className="w-3.5 h-3.5" />
                )}
                {worker?.isOnline ? t('ONLINE', 'ऑनलाइन') : t('OFFLINE', 'ऑफ़लाइन')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {workerCategoriesList.map((cat) => (
                <span
                  key={cat}
                  className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200"
                >
                  {cat}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEditingCategories((v) => !v)}
              className="text-xs font-bold text-blue-600 hover:underline shrink-0"
            >
              {editingCategories ? t('Close', 'बंद करें') : t('+ Change Work Categories', '+ काम बदलें')}
            </button>
          </div>

          {editingCategories && (
            <div className="bg-slate-50 border border-gray-200 rounded-xl p-3 space-y-2.5">
              <p className="text-xs font-semibold text-gray-700">
                {t('Select all work categories you can do:', 'वे सभी काम चुनें जो आप कर सकते हैं:')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allPlatformCategories.map((c) => {
                  const selected = selectedCatsDraft.some((d) => d.toLowerCase() === c.name.toLowerCase());
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSelectedCatsDraft((prev) =>
                          selected
                            ? prev.filter((d) => d.toLowerCase() !== c.name.toLowerCase())
                            : [...prev, c.name]
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400'
                      }`}
                    >
                      {c.icon} {lang === 'hi' && c.nameHindi ? c.nameHindi : c.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSaveWorkerCategories}
                  disabled={savingCats || selectedCatsDraft.length === 0}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  {savingCats ? t('Saving...', 'सेव हो रहा...') : t('Save Categories', 'श्रेणियाँ सेव करें')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3 App Sub-Tabs */}
        <div className="bg-white rounded-2xl p-1 border border-gray-200 grid grid-cols-3 gap-1 shadow-xs">
          <button
            type="button"
            onClick={() => setDashTab('jobs')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors ${
              dashTab === 'jobs' ? 'bg-blue-600 text-white shadow-xs' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t('Duty & Jobs', 'काम देखें')} ({displayedAvailableJobs.length})
          </button>
          <button
            type="button"
            onClick={() => setDashTab('active')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
              dashTab === 'active' ? 'bg-blue-600 text-white shadow-xs' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span>{t('Active Job', 'चालू काम')}</span>
            {activeJob && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setDashTab('wallet');
              loadWallet();
            }}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors ${
              dashTab === 'wallet' ? 'bg-blue-600 text-white shadow-xs' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t('Wallet', 'वॉलेट')} (₹{formatRupees(wallet.currentBalance)})
          </button>
        </div>

        {/* Notification Alert Readiness Strip */}
        {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Bell className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold text-amber-950">
                  {t('Job Push Notifications Are Off', 'नए काम का पुश नोटिफिकेशन बंद है')}
                </p>
                <p className="text-amber-800 mt-0.5">
                  {notifPerm === 'denied'
                    ? t(
                        'Blocked in browser site settings — tap the lock icon near the URL bar and set Notifications to Allow.',
                        'ब्राउज़र सेटिंग में नोटिफिकेशन ब्लॉक हैं — ऊपर URL बार के पास Settings/ताला आइकन से Notifications को Allow करें।'
                      )
                    : t(
                        'Enable notifications so you immediately hear new nearby customer bookings.',
                        'जब कोई ग्राहक काम पोस्ट करे तो तुरंत सूचना पाने के लिए इसे Allow करें।'
                      )}
                </p>
              </div>
            </div>
            {notifPerm !== 'denied' && (
              <button
                type="button"
                onClick={handleEnableJobPush}
                disabled={enablingPush}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 disabled:opacity-60"
              >
                {enablingPush ? t('Enabling...', 'चालू हो रहा...') : t('Enable Job Alerts', 'नोटिफिकेशन चालू करें')}
              </button>
            )}
          </div>
        )}

        {/* Global Alerts */}
        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl text-sm flex items-start gap-2.5 border border-red-200">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="flex-1">{error}</p>
          </div>
        )}
        {successMsg && (
          <div className="p-4 bg-emerald-50 text-emerald-800 rounded-xl text-sm flex items-start gap-2.5 border border-emerald-200">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            <p className="flex-1">{successMsg}</p>
          </div>
        )}

        {/* Pending Customer Rating Prompt after Job Completion */}
        {(dashTab === 'jobs' || dashTab === 'active') && pendingRatingJobs.length > 0 && (
          <div className="space-y-3">
            {pendingRatingJobs.slice(0, 2).map((pj) => {
              const selectedStars = rateStarsByJob[pj.id] ?? 5;
              const isSubmittingThis = ratingSubmittingId === pj.id;
              return (
                <div
                  key={pj.id}
                  className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950">
                        ★ {t('Pending Customer Rating', 'ग्राहक रेटिंग बाकी')}
                      </span>
                      <h3 className="font-bold text-gray-900 mt-1 text-sm sm:text-base">
                        {t(
                          `Rate Customer: ${pj.customerName || 'Customer'}`,
                          `ग्राहक को रेटिंग दें: ${pj.customerName || 'Customer'}`
                        )}
                      </h3>
                      <p className="text-xs text-gray-600">
                        {pj.category} · <span className="font-mono">{pj.jobNumber || pj.id.slice(0, 8)}</span>
                      </p>
                    </div>
                    <span className="text-xs font-bold text-amber-800 bg-white px-2.5 py-1 rounded-full border border-amber-200">
                      {selectedStars}/5 ★
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setRateStarsByJob((prev) => ({ ...prev, [pj.id]: n }))
                        }
                        aria-label={`Rate ${n} stars`}
                        className={`p-2 rounded-xl border transition-colors ${
                          n <= selectedStars
                            ? 'bg-white border-amber-400 shadow-xs'
                            : 'bg-white/60 border-amber-200/70'
                        }`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            n <= selectedStars ? 'text-amber-400 fill-amber-400' : 'text-gray-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rateCommentByJob[pj.id] || ''}
                      onChange={(e) =>
                        setRateCommentByJob((prev) => ({ ...prev, [pj.id]: e.target.value }))
                      }
                      placeholder={t(
                        'Optional feedback about customer behavior...',
                        'ग्राहक के व्यवहार के बारे में लिखें (वैकल्पिक)...'
                      )}
                      className="flex-1 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="button"
                      disabled={isSubmittingThis}
                      onClick={() => handleRateCustomer(pj)}
                      className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs sm:text-sm shrink-0 disabled:opacity-50"
                    >
                      {isSubmittingThis
                        ? t('Submitting...', 'सबमिट हो रहा है...')
                        : t('Submit Rating', 'रेटिंग सबमिट करें')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: Active Assigned Job Panel */}
        {dashTab === 'active' && !activeJob && (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3">
            <Briefcase className="w-10 h-10 text-gray-300 mx-auto" />
            <h2 className="font-bold text-gray-900">
              {t('No Active Job Right Now', 'अभी कोई चालू काम नहीं है')}
            </h2>
            <p className="text-xs text-gray-500">
              {t(
                'Go Online and accept a request from Duty & Jobs.',
                'ऊपर Duty & Jobs टैब से Online होकर कोई नया काम स्वीकार करें।'
              )}
            </p>
            <button
              type="button"
              onClick={() => setDashTab('jobs')}
              className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold"
            >
              {t('Browse Available Jobs', 'उपलब्ध काम देखें')}
            </button>
          </div>
        )}

        {activeJob && (dashTab === 'active' || dashTab === 'jobs') && (
          <div
            className={`bg-white rounded-2xl shadow-sm border-2 p-5 sm:p-6 space-y-5 ${
              isSelfBookedActive ? 'border-amber-400' : 'border-blue-200'
            }`}
          >
            {isSelfBookedActive && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm space-y-1">
                    <p className="font-bold text-amber-950">
                      {t(
                        'Self-Booked Assignment Detected (Your Own Customer Post)',
                        'चेतावनी: आप अपनी ही पोस्ट की गई बुकिंग में फंसे हुए हैं!'
                      )}
                    </p>
                    <p className="text-amber-900 leading-relaxed">
                      {t(
                        'You accepted your own customer job earlier. Because an active assignment sets your worker status to BUSY, new notifications from other customers stop until you release this job.',
                        'यह काम आपने खुद Customer बनकर पोस्ट किया था। इस वजह से आपका स्टेटस BUSY है और दूसरे ग्राहकों के नए काम के नोटिफिकेशन रुके हो सकते हैं। नीचे बटन दबाकर तुरंत बाहर निकलें।'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleReleaseAssignment(activeJob.id, true)}
                  disabled={busyAction === 'release_job'}
                  className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {busyAction === 'release_job' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogOut className="w-4 h-4" />
                  )}
                  {t(
                    'Release Self-Booked Job & Go Free Now',
                    'इस Self-Booked काम से बाहर निकलें और मुक्त हों'
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                  <Briefcase className="w-3.5 h-3.5" />
                  ACTIVE JOB • {activeJob.jobNumber || activeJob.id}
                </span>
                <h2 className="text-xl font-bold text-gray-900 mt-2">{activeJob.category}</h2>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                  isJobInProgress
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {activeJob.status}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-sm bg-gray-50 p-4 rounded-xl border border-gray-100">
              <div>
                <p className="text-xs text-gray-500">Customer</p>
                <p className="font-semibold text-gray-900">
                  {activeJob.customerName || 'Customer'}
                </p>
                {(activeJobPhone || activeJob.customerPhone) && (
                  <a
                    href={`tel:${activeJobPhone || activeJob.customerPhone}`}
                    className="inline-flex items-center gap-1.5 mt-1 text-blue-700 font-semibold hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {activeJobPhone || activeJob.customerPhone}
                  </a>
                )}
              </div>
              <div>
                <p className="text-xs text-gray-500">Location & Rate</p>
                <p className="font-medium text-gray-900 line-clamp-2">
                  {formatJobAddress(activeJob)}
                </p>
                <p className="text-xs font-semibold text-emerald-700 mt-1">
                  ₹{activeJob.hourlyRate || 150}/hr • Est. {activeJob.estimatedHours || 1} hr(s) •{' '}
                  {assignedCount}/{requiredWorkers} worker(s)
                </p>
              </div>
            </div>

            {/* Live Work Timer */}
            {isJobInProgress && startedAtMs > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-emerald-800">
                  <Clock className="w-5 h-5 animate-pulse" />
                  <span className="font-semibold text-sm">Work Timer Running</span>
                </div>
                <span className="font-mono text-2xl font-bold text-emerald-900">
                  {formatDuration(startedAtMs, nowMs)}
                </span>
              </div>
            )}

            {/* Step 1: Google Maps Navigation + Mark Arrived */}
            <a
              href={getCustomerGoogleMapsUrl(activeJob)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <MapPin className="w-4 h-4" />
              {t('Navigate to Customer in Google Maps App', 'Google Maps ऐप में ग्राहक की लोकेशन खोलें')}
            </a>

            {!isJobInProgress && activeJob.status !== 'WORKER_ARRIVED' && (
              <button
                onClick={handleMarkArrived}
                disabled={busyAction === 'arrived'}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {busyAction === 'arrived' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
                Mark Arrived at Customer Location
              </button>
            )}

            {/* Step 2: Enter Start OTP */}
            {!isJobInProgress && (
              <form onSubmit={handleVerifyStartOtp} className="space-y-3 border-t border-gray-100 pt-4">
                {!slotsReady && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Waiting for all {requiredWorkers} worker slots ({assignedCount} joined so far) before starting work.
                  </p>
                )}
                <label className="block text-sm font-semibold text-gray-800">
                  Enter Customer&apos;s 4-Digit Start Work OTP
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={startOtpInput}
                    onChange={(e) => setStartOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 4821"
                    className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'start_otp' || startOtpInput.length !== 4 || !slotsReady}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {busyAction === 'start_otp' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    Start Work
                  </button>
                </div>
              </form>
            )}

            {/* Step 3: Enter End OTP */}
            {isJobInProgress && (
              <form onSubmit={handleVerifyEndOtp} className="space-y-3 border-t border-gray-100 pt-4">
                <label className="block text-sm font-semibold text-gray-800">
                  Ask Customer for 4-Digit End Work OTP to Finish Job
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={endOtpInput}
                    onChange={(e) => setEndOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 9134"
                    className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'end_otp' || endOtpInput.length !== 4}
                    className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {busyAction === 'end_otp' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Complete Job
                  </button>
                </div>
              </form>
            )}

            {!isJobInProgress && !isSelfBookedActive && (
              <div className="border-t border-gray-100 pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleReleaseAssignment(activeJob.id, false)}
                  disabled={busyAction === 'release_job'}
                  className="px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl border border-red-200 transition-colors disabled:opacity-50"
                >
                  {t('Cancel Assignment (Before Start)', 'काम शुरू करने से पहले छोड़ें')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 1: Go Online / Offline Duty + Available Jobs */}
        {dashTab === 'jobs' && (
          <>
            <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 text-center">
              <div className="flex flex-col items-center justify-center py-2">
                <button
                  onClick={() => handleToggleOnline()}
                  disabled={isUpdating}
                  className={`relative w-36 h-36 rounded-full flex flex-col items-center justify-center text-white transition-all duration-300 shadow-lg ${
                    worker?.isOnline
                      ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-200'
                      : 'bg-gray-400 hover:bg-gray-500 shadow-gray-200'
                  } ${isUpdating ? 'opacity-80 scale-95' : 'hover:scale-105'}`}
                >
                  {isUpdating ? (
                    <Loader2 className="w-12 h-12 animate-spin" />
                  ) : (
                    <>
                      <Power className="w-12 h-12 mb-1.5" />
                      <span className="text-base font-bold font-plus-jakarta">
                        {worker?.isOnline ? t('GO OFFLINE', 'ऑफ़लाइन हों') : t('GO ONLINE', 'ऑनलाइन हों')}
                      </span>
                    </>
                  )}
                </button>
                <p className={`mt-3 text-xs sm:text-sm font-medium ${worker?.isOnline ? 'text-emerald-600' : 'text-gray-500'}`}>
                  {worker?.isOnline
                    ? t('You are ONLINE and visible to customers', 'आप अभी ONLINE हैं — ग्राहक आपको देख सकते हैं')
                    : t('You are OFFLINE — tap above to start receiving jobs', 'आप OFFLINE हैं — काम पाने के लिए ऊपर दबाएँ')}
                </p>
              </div>

              {worker?.isOnline && lastLocation && (
                <div className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs text-gray-600 bg-gray-50 py-1 px-3 rounded-full">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  {t('GPS location sharing active', 'GPS लोकेशन शेयरिंग चालू है')}
                </div>
              )}
            </div>

            {/* Available Jobs Feed */}
            <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-gray-900 font-plus-jakarta">
                    {t('Available Jobs', 'उपलब्ध काम')} ({displayedAvailableJobs.length})
                  </h2>
                  <p className="text-xs text-gray-500">
                    {t('Accept open customer requests near your area.', 'अपने क्षेत्र के पास मौजूद काम स्वीकार करें।')}
                    {hiddenOpenJobsCount > 0 && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={resetHiddenJobs}
                          className="text-blue-600 hover:underline font-semibold"
                        >
                          {t(
                            `Show hidden jobs (${hiddenOpenJobsCount})`,
                            `छिपाए गए काम दिखाएँ (${hiddenOpenJobsCount})`
                          )}
                        </button>
                      </>
                    )}
                  </p>
                </div>
            <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCategoryFilterMode('matching')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  categoryFilterMode === 'matching'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-gray-600'
                }`}
              >
                {t('My Work Categories', 'मेरे चुने काम')}
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilterMode('all')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  categoryFilterMode === 'all' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'
                }`}
              >
                {t(`All Jobs (${availableJobs.length})`, `सभी काम (${availableJobs.length})`)}
              </button>
            </div>
          </div>

          {displayedAvailableJobs.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-sm text-gray-600">
                {categoryFilterMode === 'matching'
                  ? t(
                      'No open jobs right now in your chosen work categories.',
                      'आपकी चुनी गई श्रेणियों में अभी कोई खुला काम नहीं है।'
                    )
                  : t('No open jobs right now.', 'अभी कोई खुला काम नहीं है।')}
              </p>
              {categoryFilterMode === 'matching' && availableJobs.length > 0 && (
                <button
                  onClick={() => setCategoryFilterMode('all')}
                  className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
                >
                  {t(`View all ${availableJobs.length} open jobs →`, `सभी ${availableJobs.length} काम देखें →`)}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {displayedAvailableJobs.map((job) => {
                const rate = Number(job.hourlyRate) || 150;
                const hrs = Number(job.estimatedHours) || 1;
                const assigned = Array.isArray(job.assignedWorkerIds)
                  ? job.assignedWorkerIds.length
                  : 0;
                const required = Number(job.requiredWorkers) || 1;

                return (
                  <div
                    key={job.id}
                    className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      job._isOwnPost
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-gray-900">{job.category}</span>
                        {categoryFilterMode === 'all' && job._matchesSkills && !job._isOwnPost && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ {t('Matches Your Skills', 'आपके काम से मेल')}
                          </span>
                        )}
                        {job._isOwnPost && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                            🙋 {t('Your Own Post', 'आपकी अपनी पोस्ट')}
                          </span>
                        )}
                        {job._distanceKm !== null && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              job._distanceKm <= 1
                                ? 'bg-green-100 text-green-800 border border-green-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            📍 {formatDistanceLabel(job._distanceKm, lang)}
                            {job._etaMinutes ? ` · ~${job._etaMinutes}m` : ''}
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            job.scheduleType === 'SCHEDULED'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {formatScheduleLabel(job, lang)}
                        </span>
                        <span className="text-[11px] font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                          {job.jobNumber || job.id.slice(0, 8)}
                        </span>
                        {required > 1 && (
                          <span className="text-[11px] font-semibold bg-amber-50 text-amber-800 px-2 py-0.5 rounded">
                            {assigned}/{required} workers
                          </span>
                        )}
                      </div>
                      {job.description && (
                        <p className="text-xs text-gray-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                          {job.description}
                        </p>
                      )}
                      <p className="text-sm text-gray-600 flex items-start gap-1.5">
                        <MapPin className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                        <span>
                          {formatJobAddress(job, 'Nearby location')}
                        </span>
                      </p>
                      {(() => {
                        const grossEst = rate * hrs;
                        const commPct = Number(wallet.commissionPercent ?? 10);
                        const commEst = Math.round(grossEst * (commPct / 100) * 100) / 100;
                        const netEst = Math.max(0, Math.round((grossEst - commEst) * 100) / 100);
                        return (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-1">
                            <span className="inline-flex items-center gap-0.5 font-semibold text-gray-800">
                              <IndianRupee className="w-3.5 h-3.5" />
                              {rate}/hr × {hrs}h = ₹{formatRupees(grossEst)}
                            </span>
                            {commPct > 0 && (
                              <span className="text-amber-700 font-medium">
                                −{commPct}% {t('Fee', 'कमीशन')} (-₹{formatRupees(commEst)})
                              </span>
                            )}
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              {t('Est. Net', 'आपकी कमाई')}: ₹{formatRupees(netEst)}
                            </span>
                          </div>
                        );
                      })()}
                      {job._isOwnPost && (
                        <p className="text-[11px] text-amber-900 bg-amber-100/70 px-2.5 py-1.5 rounded-lg border border-amber-200 mt-1">
                          {t(
                            'You posted this job as a Customer — self-accepting is blocked for safety. Nearby workers can still accept it.',
                            'यह काम आपने Customer के रूप में पोस्ट किया है — सुरक्षा के लिए आप इसे खुद स्वीकार नहीं कर सकते। पास के दूसरे कामगार इसे Accept कर सकते हैं।'
                          )}
                        </p>
                      )}
                    </div>

                    {job._isOwnPost ? (
                      <div className="flex flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2 bg-gray-200 text-gray-500 rounded-xl text-xs font-bold cursor-not-allowed"
                        >
                          {t('Own Post · Accept Blocked', 'खुद की पोस्ट (Accept बंद)')}
                        </button>
                        <Link
                          href={`/jobs/${job.id}`}
                          className="px-4 py-2 bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
                        >
                          {t('View / Manage Post', 'पोस्ट देखें / रद्द करें')}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 shrink-0">
                        <button
                          onClick={() => handleAcceptJob(job)}
                          disabled={Boolean(activeJob) || busyAction === `accept_${job.id}`}
                          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {busyAction === `accept_${job.id}` && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          {activeJob ? 'Finish Active Job' : 'Accept Job'}
                        </button>
                        <button
                          type="button"
                          onClick={() => hideOpenJob(job.id)}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          {t('Hide / Ignore', 'छिपाएँ / Ignore')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
          </>
        )}

        {/* TAB 3: Wallet & Withdrawals */}
        {dashTab === 'wallet' && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-4 text-center">
                <p className="text-xl font-bold text-gray-900">
                  {worker?.completedJobs || worker?.stats?.completedJobs || worker?.totalJobs || 0}
                </p>
                <p className="text-[11px] text-gray-500 uppercase mt-1">{t('Jobs', 'काम')}</p>
              </div>
              <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-4 text-center">
                <p className="text-xl font-bold text-gray-900">
                  {Number(worker?.averageRating || worker?.stats?.averageRating || 0).toFixed(1)}★
                </p>
                <p className="text-[11px] text-gray-500 uppercase mt-1">{t('Rating', 'रेटिंग')}</p>
              </div>
              <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-4 text-center">
                <p className="text-xl font-bold text-emerald-700">
                  ₹{formatRupees(wallet.currentBalance)}
                </p>
                <p className="text-[11px] text-gray-500 uppercase mt-1">{t('Withdrawable (Net)', 'निकालने योग्य')}</p>
              </div>
              <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-4 text-center">
                <p className="text-xl font-bold text-gray-900">
                  ₹{formatRupees(wallet.totalEarnings)}
                </p>
                <p className="text-[11px] text-gray-500 uppercase mt-1">{t('Net Earned', 'शुद्ध कमाई')}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Wallet className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-bold text-gray-900 font-plus-jakarta">
                {t('Earnings & Withdrawals', 'कमाई और निकासी')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowWalletHistory((v) => !v)}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              {showWalletHistory ? 'Hide History' : `History (${wallet.history.length})`}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs bg-amber-50/70 border border-amber-200/80 p-3 rounded-xl">
            <div>
              <span className="text-gray-600 block">{t('Gross Work Value', 'कुल काम की राशि')}</span>
              <span className="text-sm font-bold text-gray-900">
                ₹{formatRupees(wallet.grossEarnings ?? wallet.totalEarnings)}
              </span>
            </div>
            <div>
              <span className="text-gray-600 block">
                {t(`Commission (${wallet.commissionPercent ?? 10}%)`, `कमीशन (${wallet.commissionPercent ?? 10}%)`)}
              </span>
              <span className="text-sm font-bold text-red-600">
                -₹{formatRupees(wallet.totalCommissionDeducted ?? 0)}
              </span>
            </div>
            <div>
              <span className="text-gray-600 block">{t('Net Worker Share', 'आपका शुद्ध हिस्सा')}</span>
              <span className="text-sm font-bold text-emerald-700">
                ₹{formatRupees(wallet.totalEarnings)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs bg-gray-50 p-3 rounded-xl">
            <div>
              <span className="text-gray-500 block">{t('Available Net', 'उपलब्ध (निकासी योग्य)')}</span>
              <span className="text-sm font-bold text-emerald-700">₹{formatRupees(wallet.currentBalance)}</span>
            </div>
            <div>
              <span className="text-gray-500 block">{t('Pending Payout', 'बाकी भुगतान')}</span>
              <span className="text-sm font-bold text-amber-700">₹{formatRupees(wallet.pendingWithdrawals)}</span>
            </div>
            <div>
              <span className="text-gray-500 block">{t('Paid Out', 'भुगतान हो चुका')}</span>
              <span className="text-sm font-bold text-gray-900">₹{formatRupees(wallet.totalWithdrawn)}</span>
            </div>
          </div>

          <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  {t('Payout Destination (UPI / Bank)', 'पैसे प्राप्त करने का माध्यम (UPI / बैंक)')}
                </p>
                {wallet.payoutDetails?.upiId ? (
                  <p className="text-sm font-semibold text-gray-900 mt-0.5">
                    UPI: {wallet.payoutDetails.upiId}
                  </p>
                ) : wallet.payoutDetails?.bankAccountNumber ? (
                  <p className="text-sm font-semibold text-gray-900 mt-0.5">
                    A/C: {wallet.payoutDetails.bankAccountNumber} ({wallet.payoutDetails.ifscCode})
                  </p>
                ) : (
                  <p className="text-xs text-amber-800 mt-0.5">
                    {t('Not set — add UPI ID or Bank details to withdraw.', 'अभी सेट नहीं है — पैसे निकालने के लिए UPI ID या बैंक जोड़ें।')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingPayout((v) => !v)}
                className="px-3 py-1.5 bg-white border border-blue-200 rounded-xl text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                {editingPayout ? t('Cancel', 'रद्द करें') : wallet.payoutDetails ? t('Edit', 'बदलें') : t('+ Add UPI / Bank', '+ जोड़ें')}
              </button>
            </div>

            {editingPayout && (
              <form onSubmit={handleSavePayoutDetails} className="space-y-2.5 pt-2 border-t border-blue-200/70">
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPayoutMethodInput('UPI')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold ${
                      payoutMethodInput === 'UPI' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 border border-gray-200'
                    }`}
                  >
                    UPI ID (Fastest)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutMethodInput('BANK')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold ${
                      payoutMethodInput === 'BANK' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 border border-gray-200'
                    }`}
                  >
                    Bank Account
                  </button>
                </div>

                {payoutMethodInput === 'UPI' ? (
                  <input
                    type="text"
                    value={upiInput}
                    onChange={(e) => setUpiInput(e.target.value)}
                    placeholder="e.g. 9876543210@ybl or name@okaxis"
                    className="w-full px-3.5 py-2 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                ) : (
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={accountHolderInput}
                      onChange={(e) => setAccountHolderInput(e.target.value)}
                      placeholder="Account Holder Name"
                      className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-sm"
                    />
                    <input
                      type="text"
                      value={bankAccountInput}
                      onChange={(e) => setBankAccountInput(e.target.value)}
                      placeholder="Account Number"
                      className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={ifscInput}
                      onChange={(e) => setIfscInput(e.target.value.toUpperCase())}
                      placeholder="IFSC (e.g. SBIN0001234)"
                      className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-sm uppercase"
                      required
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busyAction === 'payout_details'}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {busyAction === 'payout_details' ? t('Saving...', 'सेव हो रहा है...') : t('Save Payout Details', 'विवरण सेव करें')}
                </button>
              </form>
            )}
          </div>

          <form onSubmit={handleRequestWithdrawal} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="number"
              min={100}
              step="any"
              max={Math.max(100, wallet.currentBalance)}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder={`Enter amount (min ₹100, max ₹${formatRupees(wallet.currentBalance)})`}
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={busyAction === 'withdraw' || wallet.currentBalance < 100}
              className="px-5 py-2.5 bg-gray-900 hover:bg-black text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {busyAction === 'withdraw' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-4 h-4" />
              )}
              {t('Withdraw Balance', 'पैसे निकालें')}
            </button>
          </form>

          {showWalletHistory && wallet.history.length > 0 && (
            <div className="divide-y divide-gray-100 border-t border-gray-100 pt-2">
              {wallet.history.slice(0, 12).map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">
                      {item.type === 'EARNING' ? t('Job Earning', 'काम की कमाई') : t('Withdrawal Request', 'निकासी अनुरोध')}
                    </p>
                    <p className="text-gray-500">
                      {item.date ? new Date(item.date).toLocaleDateString('en-IN') : ''} •{' '}
                      <span className={item.status === 'PAID' ? 'text-emerald-700 font-semibold' : item.status === 'FAILED' ? 'text-red-600 font-semibold' : ''}>
                        {item.status}
                      </span>
                      {item.payoutDestination ? ` · ${item.payoutDestination}` : ''}
                    </p>
                    {item.type === 'EARNING' && item.grossAmount !== undefined && (
                      <p className="text-[11px] text-gray-600 mt-0.5">
                        Gross ₹{formatRupees(item.grossAmount)} −{' '}
                        <span className="text-red-600 font-medium">
                          ₹{formatRupees(item.commissionAmount ?? 0)} ({item.commissionPercent ?? 10}% fee)
                        </span>{' '}
                        = <span className="text-emerald-700 font-semibold">₹{formatRupees(item.amount)} net</span>
                      </p>
                    )}
                    {item.payoutReference && (
                      <p className="text-[11px] text-emerald-700 font-mono mt-0.5">UTR/Ref: {item.payoutReference}</p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-gray-600 mt-0.5">Note: {item.notes}</p>
                    )}
                  </div>
                  <span
                    className={`font-bold shrink-0 ${
                      item.type === 'EARNING' ? 'text-emerald-700' : 'text-blue-700'
                    }`}
                  >
                    {item.type === 'EARNING' ? '+' : '-'}₹{formatRupees(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function WorkerDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <WorkerDashboardContent />
    </Suspense>
  );
}
