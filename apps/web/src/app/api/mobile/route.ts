import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { geohashForLocation } from 'geofire-common';
import { adminDb, adminAuth } from '@/lib/firebase-admin';
import { sendPushNotification } from '@/lib/notifications';
import { uploadImageAsset } from '@/lib/storage';
import {
  APPROVED_WORKER_STATUSES,
  dispatchJobGeoNotifications,
  findNearbyWorkersCore,
} from '@/lib/geo-server';
import {
  activateJobAfterPayment,
  calculateCommissionSplit,
  getCommissionRate,
  roundRupees,
  verifyRazorpayPaymentOnGateway,
} from '@/lib/razorpay-server';
import { parseLatLng } from '@/lib/geo-utils';
import { serviceCategories, isCategoryDocBlocked, isMedicalCategoryName } from '@/config/site';

async function verifyToken(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Unauthorized: Missing or invalid token');
  }
  const token = authHeader.split('Bearer ')[1];
  return await adminAuth().verifyIdToken(token);
}

const MAX_PROFILE_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

function parseValidatedBase64Image(raw: unknown): {
  buffer: Buffer;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Missing base64Image');
  }

  let base64Payload = raw.trim();
  let declaredMime: string | null = null;
  const dataUriMatch = /^data:([^;,]+);base64,(.*)$/i.exec(base64Payload);
  if (dataUriMatch) {
    declaredMime = dataUriMatch[1].trim().toLowerCase();
    base64Payload = dataUriMatch[2].trim();
  }

  if (
    declaredMime &&
    !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(declaredMime)
  ) {
    throw new Error('Unsupported image format. Only JPEG, PNG, and WEBP images are allowed.');
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (!buffer || buffer.length === 0) {
    throw new Error('Invalid image payload.');
  }
  if (buffer.length > MAX_PROFILE_PHOTO_BYTES) {
    throw new Error('Image size exceeds the maximum 4 MB limit.');
  }

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg) {
    return { buffer, contentType: 'image/jpeg', extension: 'jpg' };
  }
  if (isPng) {
    return { buffer, contentType: 'image/png', extension: 'png' };
  }
  if (isWebp) {
    return { buffer, contentType: 'image/webp', extension: 'webp' };
  }

  throw new Error('Invalid image file header. Only valid JPEG, PNG, or WEBP images are accepted.');
}

async function resolveAuthoritativeHourlyRate(
  db: ReturnType<typeof adminDb>,
  params: {
    category?: string;
    targetWorkerId?: string | null;
    district?: string;
    block?: string;
  }
): Promise<number> {
  const { category, targetWorkerId, district, block } = params;

  if (targetWorkerId) {
    const targetSnap = await db.collection('workers').doc(String(targetWorkerId)).get();
    if (!targetSnap.exists) {
      throw new Error('Selected worker was not found.');
    }
    const targetData = targetSnap.data() || {};
    const status = String(targetData.verificationStatus || '').toUpperCase();
    if (!APPROVED_WORKER_STATUSES.includes(status) || targetData.status === 'DELETED') {
      throw new Error('Selected worker is not currently active or verified.');
    }
    const targetRate = Number(targetData.hourlyRate);
    if (Number.isFinite(targetRate) && targetRate > 0) {
      return roundRupees(targetRate);
    }
  }

  const catRaw = String(category || '').trim();
  if (!catRaw) {
    return 150;
  }
  const catLower = catRaw.toLowerCase();
  const distLower = String(district || '').trim().toLowerCase();
  const blockLower = String(block || '').trim().toLowerCase();

  const catSnap = await db.collection('categories').get();
  const matches = catSnap.docs
    .map((d) => ({ id: d.id, ...d.data() } as any))
    .filter((d) => String(d.name || '').trim().toLowerCase() === catLower || String(d.slug || '').trim().toLowerCase() === catLower);

  if (matches.length > 0) {
    const activeMatches = matches.filter((m) => !isCategoryDocBlocked(m));
    if (activeMatches.length === 0) {
      throw new Error(`Category "${catRaw}" is temporarily paused or blocked.`);
    }
    // Prefer exact block+district match -> district match -> unscoped global match
    const scored = activeMatches
      .map((m) => {
        const md = String(m.district || '').trim().toLowerCase();
        const mb = String(m.block || '').trim().toLowerCase();
        let score = 0;
        if (md && distLower && md !== distLower) score -= 10;
        if (mb && blockLower && mb !== blockLower) score -= 10;
        if (md && distLower && md === distLower) score += 2;
        if (mb && blockLower && mb === blockLower) score += 3;
        if (!md && !mb) score += 1;
        return { m, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.m;
    const baseRate = Number(best?.baseRate);
    if (Number.isFinite(baseRate) && baseRate > 0) {
      return roundRupees(baseRate);
    }
  }

  if (isMedicalCategoryName(catRaw)) {
    throw new Error(`Category "${catRaw}" is temporarily unavailable.`);
  }
  const staticCat = serviceCategories.find(
    (s) => s.name.toLowerCase() === catLower || s.slug.toLowerCase() === catLower
  );
  if (staticCat && staticCat.baseRate > 0) {
    return staticCat.baseRate;
  }

  return 150;
}

function resolveAssignmentFinancials(assignData: any, fallbackRate: number) {
  const gross = roundRupees(Number(assignData?.grossWorkerAmount) || 0);
  const storedComm = Number(assignData?.commissionAmount);
  const storedNet = Number(assignData?.netWorkerAmount);
  const hasStoredPct = typeof assignData?.commissionRatePercent === 'number';

  if (
    gross > 0 &&
    !hasStoredPct &&
    storedComm === 0 &&
    fallbackRate > 0 &&
    roundRupees(gross * fallbackRate) > 0
  ) {
    const split = calculateCommissionSplit(gross, fallbackRate);
    return {
      grossAmount: split.grossAmount,
      commissionAmount: split.commissionAmount,
      netAmount: split.netWorkerAmount,
      commissionPercent: roundRupees(fallbackRate * 100),
    };
  }

  const net = Number.isFinite(storedNet)
    ? roundRupees(storedNet)
    : calculateCommissionSplit(gross, fallbackRate).netWorkerAmount;
  const comm = Number.isFinite(storedComm)
    ? roundRupees(storedComm)
    : roundRupees(Math.max(0, gross - net));
  const pct = hasStoredPct
    ? roundRupees(assignData.commissionRatePercent)
    : gross > 0
      ? roundRupees((comm / gross) * 100)
      : roundRupees(fallbackRate * 100);

  return { grossAmount: gross, commissionAmount: comm, netAmount: net, commissionPercent: pct };
}

async function findAssignmentDoc(
  db: ReturnType<typeof adminDb>,
  jobId: string,
  workerId: string,
  transaction?: FirebaseFirestore.Transaction
) {
  const deterministicRef = db.collection('job_assignments').doc(`${jobId}_${workerId}`);
  const deterministicSnap = transaction
    ? await transaction.get(deterministicRef)
    : await deterministicRef.get();

  if (deterministicSnap.exists) {
    return deterministicSnap;
  }

  const queryRef = db
    .collection('job_assignments')
    .where('jobId', '==', jobId)
    .where('workerId', '==', workerId)
    .limit(1);
  const querySnap = transaction ? await transaction.get(queryRef) : await queryRef.get();
  return querySnap.empty ? null : querySnap.docs[0];
}

function buildJobScheduleInfo(payload: any) {
  const scheduleType = payload?.scheduleType === 'SCHEDULED' ? 'SCHEDULED' : 'INSTANT';
  const scheduleDayKey = scheduleType === 'SCHEDULED' ? String(payload?.scheduleDayKey || 'CUSTOM') : 'NOW';
  const scheduledDate = scheduleType === 'SCHEDULED' && payload?.scheduledDate ? String(payload.scheduledDate).trim() : null;
  const scheduledTime = scheduleType === 'SCHEDULED' && payload?.scheduledTime ? String(payload.scheduledTime).trim() : null;
  const scheduledAt = scheduleType === 'SCHEDULED' && payload?.scheduledAt ? String(payload.scheduledAt).trim() : null;
  const scheduleLabel =
    scheduleType === 'SCHEDULED'
      ? String(payload?.scheduleLabel || `📅 ${[scheduledDate, scheduledTime].filter(Boolean).join(' · ') || 'Scheduled'}`)
      : '⚡ तुरंत अभी (Instant)';
  return { scheduleType, scheduleDayKey, scheduledDate, scheduledTime, scheduledAt, scheduleLabel };
}

export async function POST(req: NextRequest) {
  try {
    const decodedToken = await verifyToken(req);
    const uid = decodedToken.uid;
    const body = await req.json();
    const { action, data = {} } = body;
    const db = adminDb();

    // 1. Create User Profile (Consent)
    if (action === 'createUserProfile') {
      const userRef = db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (userSnap.exists) {
        return NextResponse.json({
          success: true,
          userNumber: userSnap.data()?.userNumber,
          message: 'Profile already exists',
        });
      }

      let userNumber = '';
      await db.runTransaction(async (transaction) => {
        const counterRef = db.collection('counters').doc('users');
        const counterSnap = await transaction.get(counterRef);
        const currentCount = counterSnap.exists ? counterSnap.data()?.value || 0 : 0;
        const nextCount = currentCount + 1;
        userNumber = `USR-${nextCount.toString().padStart(6, '0')}`;
        transaction.set(counterRef, { value: nextCount }, { merge: true });
        transaction.set(userRef, {
          uid,
          userNumber,
          name: data.name || decodedToken.name || 'User',
          phone: decodedToken.phone_number || data.phone || '',
          email: decodedToken.email || data.email || '',
          photoUrl: decodedToken.picture || data.photoUrl || null,
          status: 'ACTIVE',
          hasWorkerProfile: false,
          activeMode: 'customer',
          consent: {
            termsVersion: data.consentVersions?.termsVersion || '2026-08-01',
            privacyVersion: data.consentVersions?.privacyVersion || '2026-08-01',
            acceptedAt: FieldValue.serverTimestamp(),
            ipAddress: req.headers.get('x-forwarded-for') || 'unknown',
          },
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      return NextResponse.json({ success: true, userNumber });
    }

    // 1.5 Upload Profile Photo (unified storage)
    if (action === 'uploadProfilePhoto') {
      const { base64Image } = data;
      let validated;
      try {
        validated = parseValidatedBase64Image(base64Image);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || 'Invalid profile image' },
          { status: 400 }
        );
      }

      const publicUrl = await uploadImageAsset({
        buffer: validated.buffer,
        contentType: validated.contentType,
        filePath: `${uid}/profile-${Date.now()}.${validated.extension}`,
      });

      await db.collection('users').doc(uid).set(
        {
          profilePhoto: publicUrl,
          photoUrl: publicUrl,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      const workerRef = db.collection('workers').doc(uid);
      const workerSnap = await workerRef.get();
      if (workerSnap.exists) {
        await workerRef.update({
          profilePhoto: publicUrl,
          profileUrl: publicUrl,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      return NextResponse.json({ success: true, url: publicUrl });
    }

    // 1.6 Register Web Push (PWA) subscription cleanly via Admin SDK
    if (action === 'registerWebPush') {
      const subscription = data?.subscription;
      const endpoint = typeof subscription?.endpoint === 'string' ? subscription.endpoint : '';
      const fcmToken = typeof data?.fcmToken === 'string' ? data.fcmToken : null;

      if (!endpoint && !fcmToken) {
        return NextResponse.json({ error: 'Missing push subscription or token' }, { status: 400 });
      }

      const rawKey = endpoint || fcmToken || uid;
      const deviceId = `web_${crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 20)}`;
      const payload: Record<string, any> = {
        platform: 'web-pwa',
        userAgent: typeof data?.userAgent === 'string' ? data.userAgent.slice(0, 200) : '',
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (subscription && endpoint) {
        payload.webPushSubscription = subscription;
        payload.endpoint = endpoint;
      }
      if (fcmToken) {
        payload.fcmToken = fcmToken;
      }

      await db.collection('users').doc(uid).collection('devices').doc(deviceId).set(payload, { merge: true });
      const workerRef = db.collection('workers').doc(uid);
      const workerSnap = await workerRef.get();
      if (workerSnap.exists) {
        await workerRef.collection('devices').doc(deviceId).set(payload, { merge: true });
      }

      return NextResponse.json({ success: true, deviceId });
    }

    // 2. Register Worker
    if (action === 'registerWorker') {
      const userRef = db.collection('users').doc(uid);
      const workerRef = db.collection('workers').doc(uid);

      const category = String(data.category || '').trim();
      if (!category) {
        return NextResponse.json({ error: 'Please select a service category' }, { status: 400 });
      }

      const catSnap = await db.collection('categories').get();
      const catDocsByLower = new Map<string, Record<string, any>>();
      catSnap.docs.forEach((d) => {
        const cd = d.data();
        const cname = String(cd.name || '').trim().toLowerCase();
        if (cname) catDocsByLower.set(cname, cd);
      });

      const isCatBlocked = (catName: string): boolean => {
        const lower = catName.trim().toLowerCase();
        const docData = catDocsByLower.get(lower);
        if (docData) return isCategoryDocBlocked(docData);
        return isMedicalCategoryName(catName);
      };

      const rawCombined = [
        category,
        ...(Array.isArray(data.categories) ? data.categories : []),
        ...(Array.isArray(data.skills) ? data.skills : []),
      ];
      const normalizedCategories: string[] = [];
      const seenCats = new Set<string>();
      for (const item of rawCombined) {
        const clean = String(item || '').trim();
        if (!clean || isCatBlocked(clean)) continue;
        const lower = clean.toLowerCase();
        if (seenCats.has(lower)) continue;
        seenCats.add(lower);
        normalizedCategories.push(clean);
      }
      if (isCatBlocked(category) || normalizedCategories.length === 0) {
        return NextResponse.json(
          { error: 'Selected service category is temporarily blocked/unavailable.' },
          { status: 400 }
        );
      }
      const resolvedPrimaryCategory = normalizedCategories[0];
      const skills = normalizedCategories;
      const hourlyRate = Math.max(50, Math.min(5000, Number(data.hourlyRate) || 150));
      const experience = String(data.experience || '1-3').trim();

      let workerNumber = '';
      await db.runTransaction(async (transaction) => {
        const [userSnap, workerSnap, counterWorkersSnap, counterWorkerSnap] = await Promise.all([
          transaction.get(userRef),
          transaction.get(workerRef),
          transaction.get(db.collection('counters').doc('workers')),
          transaction.get(db.collection('counters').doc('worker')),
        ]);

        if (workerSnap.exists && workerSnap.data()?.verificationStatus !== 'DELETED') {
          throw new Error('Worker profile already exists');
        }

        const existingCounter = Math.max(
          Number(counterWorkersSnap.data()?.value || 0),
          Number(counterWorkerSnap.data()?.value || 0),
          1
        );
        const nextCount = existingCounter + 1;
        workerNumber = `WRK-${nextCount.toString().padStart(6, '0')}`;

        transaction.set(db.collection('counters').doc('workers'), { value: nextCount }, { merge: true });

        const uData = userSnap.exists ? userSnap.data() || {} : {};
        const name = String(data.fullName || data.name || uData.name || decodedToken.name || 'Worker').trim();
        const phone = String(data.phone || uData.phone || decodedToken.phone_number || '').trim();
        const email = String(data.email || uData.email || decodedToken.email || '').trim();
        const photo =
          data.profilePhotoUrl ||
          data.profileUrl ||
          data.profilePhoto ||
          uData.profilePhoto ||
          uData.photoUrl ||
          decodedToken.picture ||
          null;

        const loc = data.location && typeof data.location === 'object' ? data.location : uData.address || null;
        const addressString = loc
          ? [loc.village || loc.villageOrWard || loc.locality, loc.tehsil || loc.block, loc.district, loc.state]
              .filter(Boolean)
              .join(', ')
          : String(uData.addressString || '').trim();

        transaction.set(workerRef, {
          uid,
          id: uid,
          workerNumber,
          name,
          phone,
          email,
          category,
          categories: skills,
          skills,
          hourlyRate,
          experience,
          registeredLocation: loc,
          addressString,
          profileUrl: photo,
          profilePhoto: photo,
          verificationStatus: 'PENDING',
          status: 'OFFLINE',
          isOnline: false,
          liveLocation: null,
          geohash: null,
          activeJobId: null,
          rating: 0,
          totalJobs: 0,
          consent: {
            workerTermsAccepted: true,
            workerTermsVersion: '2026-08-01',
            acceptedAt: FieldValue.serverTimestamp(),
          },
          stats: { completedJobs: 0, averageRating: 0, ratingCount: 0, totalEarnings: 0 },
          joinedAt: FieldValue.serverTimestamp(),
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        transaction.set(
          userRef,
          {
            uid,
            name,
            ...(phone ? { phone } : {}),
            ...(email ? { email } : {}),
            ...(photo ? { profilePhoto: photo, photoUrl: photo } : {}),
            ...(loc ? { address: loc, addressString } : {}),
            status: uData.status || 'ACTIVE',
            hasWorkerProfile: true,
            updatedAt: FieldValue.serverTimestamp(),
            ...(userSnap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
          },
          { merge: true }
        );
      });

      await sendPushNotification(
        uid,
        'Worker Application Submitted ⏳',
        `Your ${category} profile (${workerNumber}) is pending review. You will get an alert once approved.`,
        { type: 'SYSTEM', workerNumber, link: '/become-a-worker/status' }
      );

      return NextResponse.json({ success: true, workerNumber });
    }

    // 2.5 Update Worker's Chosen Work Categories (Approved Workers Only)
    if (action === 'updateWorkerCategories') {
      const workerRef = db.collection('workers').doc(uid);
      const workerSnap = await workerRef.get();
      if (!workerSnap.exists) throw new Error('Worker profile not found.');
      const wData = workerSnap.data()!;
      if (!APPROVED_WORKER_STATUSES.includes(wData.verificationStatus)) {
        throw new Error('Only approved workers can update their work categories.');
      }

      const rawList = [
        ...(data.category ? [data.category] : []),
        ...(Array.isArray(data.categories) ? data.categories : []),
      ];
      const nextCats: string[] = [];
      const seen = new Set<string>();
      for (const item of rawList) {
        const clean = String(item || '').trim();
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        nextCats.push(clean);
      }
      if (nextCats.length === 0) {
        throw new Error('Select at least one work category.');
      }
      const primaryCategory = String(data.category || wData.category || nextCats[0]).trim();
      if (!seen.has(primaryCategory.toLowerCase())) {
        nextCats.unshift(primaryCategory);
      }

      await workerRef.update({
        category: primaryCategory,
        categories: nextCats,
        skills: nextCats,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ success: true, category: primaryCategory, categories: nextCats });
    }

    // 3. Update Online Status (Live Location)
    if (action === 'updateWorkerOnlineStatus') {
      const { isOnline, location } = data;
      const workerRef = db.collection('workers').doc(uid);
      const workerSnap = await workerRef.get();

      if (!workerSnap.exists) throw new Error('Worker not found');
      if (!APPROVED_WORKER_STATUSES.includes(workerSnap.data()?.verificationStatus)) {
        throw new Error('Worker account is not active yet.');
      }

      if (!isOnline) {
        await workerRef.update({
          isOnline: false,
          status: 'OFFLINE',
          liveLocation: FieldValue.delete(),
          geohash: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return NextResponse.json({ success: true, isOnline: false });
      }

      const coords = parseLatLng(location);
      if (!coords) {
        throw new Error('Location is required to go online');
      }

      const activeAssignmentsSnap = await db
        .collection('job_assignments')
        .where('workerId', '==', uid)
        .where('status', 'in', ['ASSIGNED', 'IN_PROGRESS'])
        .limit(1)
        .get();
      const hasActiveAssignment = !activeAssignmentsSnap.empty;

      const hash = geohashForLocation([coords.lat, coords.lng]);
      await workerRef.update({
        isOnline: true,
        status: hasActiveAssignment ? 'BUSY' : 'ONLINE',
        ...(hasActiveAssignment ? {} : { activeJobId: null }),
        liveLocation: {
          lat: coords.lat,
          lng: coords.lng,
          latitude: coords.lat,
          longitude: coords.lng,
          geohash: hash,
          updatedAt: FieldValue.serverTimestamp(),
          lastUpdated: FieldValue.serverTimestamp(),
        },
        geohash: hash,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ success: true, isOnline: true });
    }

    // 3.5 Nearby Online Workers Search (Geo + Auto-Expand + Config Sync)
    if (action === 'getNearbyWorkers') {
      const coords = parseLatLng(data);
      if (!coords) {
        throw new Error('Valid latitude and longitude are required to search nearby workers.');
      }
      const res = await findNearbyWorkersCore({
        db,
        customerLat: coords.lat,
        customerLng: coords.lng,
        radiusKm: typeof data.radiusKm === 'number' ? data.radiusKm : undefined,
        category: data.category || null,
        autoExpand: data.autoExpand !== false,
      });
      return NextResponse.json({ success: true, ...res });
    }

    // 4. Telemetry: Report App Error
    if (action === 'reportError') {
      const { errorMessage, stackTrace, os, appVersion, deviceModel, type = 'ERROR', metadata = {} } = data;
      await db.collection('app_errors').add({
        userId: uid,
        errorMessage: errorMessage || 'Unknown Error',
        stackTrace: stackTrace || null,
        os: os || 'unknown',
        appVersion: appVersion || 'unknown',
        deviceModel: deviceModel || 'unknown',
        type,
        metadata,
        timestamp: FieldValue.serverTimestamp(),
        resolved: false,
      });
      return NextResponse.json({ success: true });
    }

    // 5. Create Razorpay Order & Pending Job
    if (action === 'createRazorpayOrder') {
      const { jobData } = data;
      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;

      if (!keyId || !keySecret) {
        throw new Error('Payment configuration missing on server.');
      }

      if (jobData?.targetWorkerId && String(jobData.targetWorkerId) === uid) {
        throw new Error('You cannot book your own worker profile.');
      }

      const hourlyRate = await resolveAuthoritativeHourlyRate(db, {
        category: jobData?.category,
        targetWorkerId: jobData?.targetWorkerId || null,
        district: jobData?.district || '',
        block: jobData?.tehsil || jobData?.block || '',
      });
      const parsedHours = parseInt(String(jobData?.estimatedHours ?? 1), 10);
      const parsedWorkers = parseInt(String(jobData?.requiredWorkers ?? 1), 10);
      const hours = Math.min(24, Math.max(1, Number.isFinite(parsedHours) ? parsedHours : 1));
      const workersCount = Math.min(20, Math.max(1, Number.isFinite(parsedWorkers) ? parsedWorkers : 1));
      const totalAmount = roundRupees(hourlyRate * hours * workersCount);
      if (totalAmount < 1) {
        throw new Error('Invalid booking total amount.');
      }

      const authHeader = 'Basic ' + Buffer.from(keyId + ':' + keySecret).toString('base64');
      const orderResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          amount: Math.round(totalAmount * 100),
          currency: 'INR',
          receipt: `rcpt_${Date.now()}`,
        }),
      });

      const rpData = await orderResponse.json();
      if (!orderResponse.ok || !rpData.id) {
        throw new Error(rpData.error?.description || 'Failed to create payment order on backend.');
      }

      const jobRef = db.collection('jobs').doc();
      const now = FieldValue.serverTimestamp();
      const otp = String(Math.floor(1000 + Math.random() * 9000));
      const endOtp = String(Math.floor(1000 + Math.random() * 9000));
      const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
      const randomStr = Math.floor(1000 + Math.random() * 9000);
      const jobNumber = `JOB-${dateStr}-${randomStr}`;

      const lat = Number(jobData?.latitude) || 0;
      const lng = Number(jobData?.longitude) || 0;
      let resolvedCustomerPhone = String(jobData?.customerPhone || decodedToken.phone_number || '').trim();
      let resolvedCustomerName = String(jobData?.customerName || '').trim();
      if (!resolvedCustomerPhone || !resolvedCustomerName) {
        const userSnap = await db.collection('users').doc(uid).get();
        if (userSnap.exists) {
          const uData = userSnap.data() || {};
          if (!resolvedCustomerPhone && uData.phone) resolvedCustomerPhone = String(uData.phone).trim();
          if (!resolvedCustomerName && uData.name) resolvedCustomerName = String(uData.name).trim();
        }
      }

      const scheduleInfo = buildJobScheduleInfo(jobData);
      const secretsRef = jobRef.collection('private').doc('secrets');
      const orderBatch = db.batch();

      orderBatch.set(jobRef, {
        jobNumber,
        status: 'PAYMENT_PENDING',
        customerId: uid,
        customerName: resolvedCustomerName || 'Customer',
        targetWorkerId: jobData?.targetWorkerId || null,
        workerIdAssigned: null,
        workerName: null,
        category: jobData?.category,
        categoryHindi: jobData?.categoryHindi || null,
        categoryDescription: jobData?.categoryDescription || null,
        description: jobData?.description,
        address: jobData?.address,
        addressString: typeof jobData?.address === 'string' ? jobData.address : '',
        location: {
          latitude: lat,
          longitude: lng,
          lat,
          lng,
          address: jobData?.address || '',
          district: jobData?.district || '',
          tehsil: jobData?.tehsil || '',
          state: jobData?.state || 'Uttarakhand',
        },
        hourlyRate,
        estimatedHours: hours,
        requiredWorkers: workersCount,
        ...scheduleInfo,
        assignedWorkerIds: [],
        razorpayOrderId: rpData.id,
        jobStartedAt: null,
        startedAt: null,
        completedAt: null,
        totalMinutes: null,
        totalAmount,
        paymentStatus: 'PENDING',
        customerRating: null,
        workerRating: null,
        createdAt: now,
        updatedAt: now,
      });

      orderBatch.set(secretsRef, {
        otp,
        endOtp,
        customerPhone: resolvedCustomerPhone,
        customerId: uid,
        createdAt: now,
        updatedAt: now,
      });

      await orderBatch.commit();

      return NextResponse.json({
        success: true,
        order_id: rpData.id,
        amount: rpData.amount,
        currency: rpData.currency,
        jobId: jobRef.id,
        key: keyId,
      });
    }

    // 5.5 Direct Job Creation (Strictly requires server-verified Razorpay payment proof)
    if (action === 'createJobDirect') {
      if (data.targetWorkerId && String(data.targetWorkerId) === uid) {
        throw new Error('You cannot book your own worker profile.');
      }

      const rzpOrderId = String(data.razorpayOrderId || data.razorpay_order_id || '').trim();
      const rzpPaymentId = String(data.razorpayPaymentId || data.razorpay_payment_id || data.paymentId || '').trim();
      const rzpSignature = String(data.razorpaySignature || data.razorpay_signature || '').trim();

      if (!rzpOrderId || !rzpPaymentId || !rzpSignature || rzpPaymentId.startsWith('pay_simulated_')) {
        return NextResponse.json(
          { error: 'Verified Razorpay payment signature is required to create a job.' },
          { status: 403 }
        );
      }

      const hourlyRate = await resolveAuthoritativeHourlyRate(db, {
        category: data.category,
        targetWorkerId: data.targetWorkerId || null,
        district: data.district || '',
        block: data.tehsil || data.block || '',
      });
      const parsedHours = parseInt(String(data.estimatedHours ?? 1), 10);
      const parsedWorkers = parseInt(String(data.requiredWorkers ?? 1), 10);
      const hours = Math.min(24, Math.max(1, Number.isFinite(parsedHours) ? parsedHours : 1));
      const workersCount = Math.min(20, Math.max(1, Number.isFinite(parsedWorkers) ? parsedWorkers : 1));
      const expectedTotal = roundRupees(hourlyRate * hours * workersCount);

      const { paidRupees } = await verifyRazorpayPaymentOnGateway({
        orderId: rzpOrderId,
        paymentId: rzpPaymentId,
        signature: rzpSignature,
        expectedMinimumRupees: expectedTotal,
      });

      const commissionRate = await getCommissionRate(db);
      const jobRef = db.collection('jobs').doc();
      const paymentRef = db.collection('payments').doc(rzpPaymentId);
      const otp = String(Math.floor(1000 + Math.random() * 9000));
      const endOtp = String(Math.floor(1000 + Math.random() * 9000));
      const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
      const randomStr = Math.floor(1000 + Math.random() * 9000);
      const jobNumber = `JOB-${dateStr}-${randomStr}`;

      const lat = Number(data.latitude) || 0;
      const lng = Number(data.longitude) || 0;
      const scheduleInfo = buildJobScheduleInfo(data);
      const split = calculateCommissionSplit(paidRupees || expectedTotal, commissionRate);

      await db.runTransaction(async (transaction) => {
        const [existingPaySnap, userSnap] = await Promise.all([
          transaction.get(paymentRef),
          transaction.get(db.collection('users').doc(uid)),
        ]);
        if (existingPaySnap.exists) {
          throw new Error('This Razorpay payment has already been used for another booking.');
        }

        const now = FieldValue.serverTimestamp();
        const uData = userSnap.exists ? userSnap.data() || {} : {};
        const resolvedName = String(data.customerName || uData.name || 'Customer').trim();
        const resolvedPhone = String(data.customerPhone || uData.phone || decodedToken.phone_number || '').trim();

        transaction.set(jobRef, {
          jobNumber,
          status: 'FINDING_WORKERS',
          customerId: uid,
          customerName: resolvedName || 'Customer',
          targetWorkerId: data.targetWorkerId || null,
          workerIdAssigned: null,
          workerName: null,
          category: data.category,
          categoryHindi: data.categoryHindi || null,
          categoryDescription: data.categoryDescription || null,
          description: data.description,
          address: data.address,
          location: {
            latitude: lat,
            longitude: lng,
            lat,
            lng,
            address: data.address || '',
            district: data.district || '',
            tehsil: data.tehsil || '',
            state: data.state || 'Uttarakhand',
          },
          hourlyRate,
          estimatedHours: hours,
          requiredWorkers: workersCount,
          ...scheduleInfo,
          assignedWorkerIds: [],
          jobStartedAt: null,
          startedAt: null,
          completedAt: null,
          totalMinutes: null,
          totalAmount: paidRupees || expectedTotal,
          razorpayOrderId: rzpOrderId,
          paymentId: rzpPaymentId,
          paymentStatus: 'PAID_TO_PLATFORM',
          commissionRatePercent: roundRupees(commissionRate * 100),
          customerRating: null,
          workerRating: null,
          createdAt: now,
          updatedAt: now,
        });

        transaction.set(jobRef.collection('private').doc('secrets'), {
          otp,
          endOtp,
          customerPhone: resolvedPhone,
          customerId: uid,
          createdAt: now,
          updatedAt: now,
        });

        transaction.set(paymentRef, {
          jobId: jobRef.id,
          jobNumber,
          customerId: uid,
          customerName: resolvedName || 'Customer',
          customerPhone: resolvedPhone,
          category: data.category || '',
          address: data.address || '',
          hourlyRate,
          estimatedHours: hours,
          requiredWorkers: workersCount,
          grossAmount: split.grossAmount,
          platformCommission: split.commissionAmount,
          workerPayable: split.netWorkerAmount,
          commissionRatePercent: roundRupees(commissionRate * 100),
          gatewayName: 'RAZORPAY',
          gatewayTransactionId: rzpPaymentId,
          razorpayOrderId: rzpOrderId,
          status: 'CAPTURED',
          createdAt: now,
          updatedAt: now,
        });
      });

      if (data.targetWorkerId) {
        await sendPushNotification(
          data.targetWorkerId,
          'New Direct Booking!',
          `${data.customerName || 'A customer'} requested your ${data.category} service (${scheduleInfo.scheduleLabel}).`,
          { type: 'NEW_JOB', jobId: jobRef.id, category: data.category, link: '/become-a-worker/dashboard' }
        );
      } else {
        const dispatchRes = await dispatchJobGeoNotifications({
          db,
          jobId: jobRef.id,
          category: data.category,
          district: data.district || '',
          scheduleType: scheduleInfo.scheduleType,
          scheduleLabel: scheduleInfo.scheduleLabel,
          latitude: lat,
          longitude: lng,
          excludeWorkerIds: [uid],
        });
        await jobRef.update({
          dispatchWave: dispatchRes.wave,
          dispatchTier: dispatchRes.tierLabel,
          dispatchedWorkerIds: dispatchRes.notifiedWorkerIds,
          lastDispatchedAt: FieldValue.serverTimestamp(),
        });
      }

      await sendPushNotification(
        uid,
        'Booking Confirmed! 🔍',
        `Your ${data.category} request (${jobNumber}) is live. Searching nearby workers for you.`,
        { type: 'JOB_UPDATE', jobId: jobRef.id, link: `/jobs/${jobRef.id}` }
      );

      return NextResponse.json({ success: true, jobId: jobRef.id, jobNumber });
    }

    // 6. Verify Payment & Activate Job
    if (action === 'verifyPayment') {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, jobId } = data;
      if (!jobId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        throw new Error('Missing payment verification fields.');
      }

      const jobRef = db.collection('jobs').doc(String(jobId));
      const preSnap = await jobRef.get();
      if (!preSnap.exists) throw new Error('Job not found');
      const preData = preSnap.data()!;
      if (preData.customerId !== uid) {
        return NextResponse.json({ error: 'Forbidden: you do not own this booking.' }, { status: 403 });
      }

      const { paidRupees } = await verifyRazorpayPaymentOnGateway({
        orderId: String(razorpay_order_id),
        paymentId: String(razorpay_payment_id),
        signature: String(razorpay_signature),
        expectedMinimumRupees: Number(preData.totalAmount) || 0,
      });

      await activateJobAfterPayment({
        db,
        jobId: String(jobId),
        orderId: String(razorpay_order_id),
        paymentId: String(razorpay_payment_id),
        paidRupees,
        expectedCustomerId: uid,
      });

      return NextResponse.json({ success: true, verified: true });
    }

    // 6.1 Authenticated Job Secrets Read (OTPs for customer/admin, phone for customer/assigned worker/admin)
    if (action === 'getJobSecrets') {
      const { jobId } = data;
      if (!jobId) throw new Error('jobId is required');
      const jobRef = db.collection('jobs').doc(String(jobId));
      const [jobSnap, secretsSnap] = await Promise.all([
        jobRef.get(),
        jobRef.collection('private').doc('secrets').get(),
      ]);
      if (!jobSnap.exists) throw new Error('Job not found');
      const jobData = jobSnap.data() || {};
      const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};
      const isAdmin = decodedToken.admin === true;
      const isCustomer = jobData.customerId === uid;
      const isAssignedWorker =
        jobData.workerIdAssigned === uid ||
        (Array.isArray(jobData.assignedWorkerIds) && jobData.assignedWorkerIds.includes(uid));

      if (!isAdmin && !isCustomer && !isAssignedWorker) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      return NextResponse.json({
        success: true,
        otp: isCustomer || isAdmin ? (secretsData.otp ?? jobData.otp ?? null) : null,
        endOtp: isCustomer || isAdmin ? (secretsData.endOtp ?? jobData.endOtp ?? null) : null,
        customerPhone:
          isCustomer || isAssignedWorker || isAdmin
            ? (secretsData.customerPhone ?? jobData.customerPhone ?? null)
            : null,
      });
    }

    // 6.2 Expand Geo Search Wave (Wave 1 1km -> Wave 2/3 Expanded + District)
    if (action === 'expandJobSearch') {
      const { jobId, force } = data;
      if (!jobId) throw new Error('Missing jobId');
      const jobRef = db.collection('jobs').doc(jobId);
      const jobSnap = await jobRef.get();
      if (!jobSnap.exists) throw new Error('Job not found');
      const jobInfo = jobSnap.data()!;
      if (jobInfo.customerId !== uid) throw new Error('Unauthorized');
      if (!['FINDING_WORKERS', 'SEARCHING', 'WORKER_ASSIGNED'].includes(jobInfo.status)) {
        return NextResponse.json({ success: true, notifiedCount: 0, skipped: true });
      }

      const prevWave = Number(jobInfo.dispatchWave) || 1;
      if (!force && prevWave >= 2) {
        return NextResponse.json({ success: true, notifiedCount: 0, alreadyExpanded: true });
      }

      const alreadySent: string[] = Array.isArray(jobInfo.dispatchedWorkerIds)
        ? jobInfo.dispatchedWorkerIds
        : [];
      const jobCoords = parseLatLng(jobInfo.location || jobInfo);
      const excludeWorkerIds = Array.from(
        new Set([
          ...(force ? [] : alreadySent),
          ...(jobInfo.customerId ? [jobInfo.customerId] : []),
        ])
      );
      const dispatchRes = await dispatchJobGeoNotifications({
        db,
        jobId,
        category: jobInfo.category || '',
        district: jobInfo.location?.district || '',
        scheduleType: jobInfo.scheduleType,
        scheduleLabel: jobInfo.scheduleLabel || '',
        latitude: jobCoords?.lat ?? null,
        longitude: jobCoords?.lng ?? null,
        excludeWorkerIds,
        forceExpand: true,
      });

      const mergedIds = Array.from(new Set([...alreadySent, ...dispatchRes.notifiedWorkerIds]));
      await jobRef.update({
        dispatchWave: Math.max(2, dispatchRes.wave),
        dispatchTier: dispatchRes.tierLabel,
        dispatchedWorkerIds: mergedIds,
        lastDispatchedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ success: true, ...dispatchRes });
    }

    // 6.5 Accept Job (Multi-Worker)
    if (action === 'acceptJob') {
      const { jobId, workerName } = data;
      const workerId = uid; // Enforce authenticated worker UID
      const commissionRate = await getCommissionRate(db);
      let resolvedStartOtp = '';

      await db.runTransaction(async (transaction) => {
        const workerRef = db.collection('workers').doc(workerId);
        const userRef = db.collection('users').doc(workerId);
        const jobRef = db.collection('jobs').doc(jobId);
        const secretsRef = jobRef.collection('private').doc('secrets');
        const activeAssignmentsQuery = db
          .collection('job_assignments')
          .where('workerId', '==', workerId)
          .where('status', 'in', ['ASSIGNED', 'IN_PROGRESS']);

        const [workerSnap, userSnap, activeSnap, jobSnap, secretsSnap] = await Promise.all([
          transaction.get(workerRef),
          transaction.get(userRef),
          transaction.get(activeAssignmentsQuery),
          transaction.get(jobRef),
          transaction.get(secretsRef),
        ]);

        if (!workerSnap.exists || !userSnap.exists) {
          throw new Error('Worker profile not found.');
        }

        const workerData = workerSnap.data();
        const userData = userSnap.data();

        if (!APPROVED_WORKER_STATUSES.includes(workerData?.verificationStatus)) {
          throw new Error('Worker is not approved to accept jobs.');
        }

        if (['DELETED', 'SUSPENDED', 'DEACTIVATED'].includes(userData?.status)) {
          throw new Error('Worker account is currently inactive.');
        }

        if (!activeSnap.empty) {
          throw new Error('You already have an active or in-progress job assignment.');
        }

        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;
        const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};

        if (jobData.customerId === workerId) {
          throw new Error('You cannot accept your own job request.');
        }

        const requiredWorkers = jobData.requiredWorkers || 1;
        const assignedWorkerIds = jobData.assignedWorkerIds || [];
        const refundedAllocations = jobData.refundedAllocations || 0;

        if (assignedWorkerIds.includes(workerId)) {
          throw new Error('You have already accepted this job.');
        }
        if (assignedWorkerIds.length + refundedAllocations >= requiredWorkers) {
          throw new Error('This job already has the required number of workers.');
        }
        if (jobData.status === 'CANCELLED' || jobData.status === 'COMPLETED') {
          throw new Error('This job is no longer available.');
        }

        const hourlyRate = Number(jobData.hourlyRate) || 150;
        const expectedHours = Number(jobData.estimatedHours) || 1;
        const split = calculateCommissionSplit(hourlyRate * expectedHours, commissionRate);

        const startOtp = String(
          secretsData.otp || jobData.otp || Math.floor(1000 + Math.random() * 9000)
        );
        const endOtp = String(
          secretsData.endOtp || jobData.endOtp || Math.floor(1000 + Math.random() * 9000)
        );
        resolvedStartOtp = startOtp;
        const resolvedWorkerName = workerName || workerData?.name || 'Worker';

        if (!secretsSnap.exists || !secretsData.otp || !secretsData.endOtp) {
          transaction.set(
            secretsRef,
            {
              otp: startOtp,
              endOtp,
              customerPhone: String(secretsData.customerPhone || jobData.customerPhone || ''),
              customerId: jobData.customerId || '',
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }

        const assignmentRef = db.collection('job_assignments').doc(`${jobId}_${workerId}`);
        transaction.set(assignmentRef, {
          jobId,
          customerId: jobData.customerId,
          workerId,
          workerName: resolvedWorkerName,
          status: 'ASSIGNED',
          grossWorkerAmount: split.grossAmount,
          commissionAmount: split.commissionAmount,
          netWorkerAmount: split.netWorkerAmount,
          commissionRatePercent: roundRupees(commissionRate * 100),
          createdAt: FieldValue.serverTimestamp(),
        });

        const newAssignedIds = [...assignedWorkerIds, workerId];
        const isFullyAssigned = newAssignedIds.length + refundedAllocations >= requiredWorkers;

        const jobUpdate: Record<string, any> = {
          assignedWorkerIds: newAssignedIds,
          updatedAt: FieldValue.serverTimestamp(),
        };

        if (isFullyAssigned) {
          jobUpdate.status = 'FULLY_ASSIGNED';
        } else if (newAssignedIds.length === 1) {
          jobUpdate.status = 'WORKER_ASSIGNED';
        }

        if (newAssignedIds.length === 1) {
          jobUpdate.workerIdAssigned = workerId;
          jobUpdate.workerName = resolvedWorkerName;
        }

        transaction.update(jobRef, jobUpdate);
        transaction.update(workerRef, {
          status: 'BUSY',
          activeJobId: jobId,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      const jobDoc = await db.collection('jobs').doc(jobId).get();
      if (jobDoc.exists && jobDoc.data()?.customerId) {
        await sendPushNotification(
          jobDoc.data()!.customerId,
          'Worker Assigned ✅',
          `${workerName || 'A worker'} has accepted your job! Share Start OTP (${resolvedStartOtp}) when they arrive.`,
          { type: 'JOB_ACCEPTED', jobId, link: `/jobs/${jobId}` }
        );
      }
      await sendPushNotification(
        workerId,
        'Booking Accepted ✅',
        `You accepted job ${jobDoc.data()?.jobNumber || ''}. Tap to navigate to customer location and enter Start OTP.`,
        { type: 'JOB_ACCEPTED', jobId, link: '/become-a-worker/dashboard' }
      );

      return NextResponse.json({ success: true });
    }

    // 6.75 Worker Arrived
    if (action === 'markWorkerArrived') {
      const { jobId } = data;
      const jobRef = db.collection('jobs').doc(jobId);
      const jobSnap = await jobRef.get();
      if (!jobSnap.exists) throw new Error('Job not found');
      const jobData = jobSnap.data()!;

      const isAssigned =
        jobData.workerIdAssigned === uid || (jobData.assignedWorkerIds || []).includes(uid);
      if (!isAssigned) throw new Error('Unauthorized');

      if (['PAYMENT_PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'DISPUTED'].includes(jobData.status)) {
        throw new Error(`Cannot mark arrived when job is ${jobData.status}.`);
      }

      await jobRef.update({
        status: 'WORKER_ARRIVED',
        updatedAt: FieldValue.serverTimestamp(),
      });

      await sendPushNotification(
        jobData.customerId,
        'Worker Arrived',
        'Your worker has arrived at the job location. Share the Start OTP to begin.',
        { type: 'WORKER_ARRIVING', jobId, link: `/jobs/${jobId}` }
      );

      return NextResponse.json({ success: true });
    }

    // 6.8 Cancel Job by Customer (before work starts)
    if (action === 'cancelJobByCustomer') {
      const { jobId, reason } = data;
      let cancelSummary: {
        paymentId: string | null;
        totalAmount: number;
        customerName: string;
        workerIds: string[];
        alreadyPaid: boolean;
      } | null = null;

      await db.runTransaction(async (t) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const jobSnap = await t.get(jobRef);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;

        if (jobData.customerId !== uid) throw new Error('Unauthorized');
        if (['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED'].includes(jobData.status)) {
          throw new Error(`Cannot cancel job in ${jobData.status} state.`);
        }

        const workerSet = new Set<string>();
        if (jobData.workerIdAssigned) workerSet.add(String(jobData.workerIdAssigned));
        if (Array.isArray(jobData.assignedWorkerIds)) {
          jobData.assignedWorkerIds.forEach((id: string) => id && workerSet.add(String(id)));
        }

        const assignSnap = await t.get(
          db.collection('job_assignments').where('jobId', '==', jobId)
        );
        const activeAssignDocs = assignSnap.docs.filter(
          (d) => !['CANCELLED', 'COMPLETED', 'WORKER_NO_SHOW'].includes(d.data().status)
        );
        activeAssignDocs.forEach((d) => {
          if (d.data().workerId) workerSet.add(String(d.data().workerId));
        });

        const workerSnaps = await Promise.all(
          Array.from(workerSet).map((wId) => t.get(db.collection('workers').doc(wId)))
        );

        const now = FieldValue.serverTimestamp();
        const paymentId = jobData.paymentId ? String(jobData.paymentId) : null;
        const alreadyPaid = Boolean(
          paymentId &&
            ['PAID_TO_PLATFORM', 'PAID'].includes(jobData.paymentStatus || '') &&
            !paymentId.startsWith('mock_') &&
            !paymentId.startsWith('pay_simulated_')
        );

        t.update(jobRef, {
          status: 'CANCELLED',
          paymentStatus: alreadyPaid ? 'REFUND_PENDING' : jobData.paymentStatus || 'CANCELLED',
          cancelReason: reason || 'Cancelled by customer',
          cancelledAt: now,
          updatedAt: now,
        });

        activeAssignDocs.forEach((d) => {
          t.update(d.ref, { status: 'CANCELLED', cancelledAt: now });
        });

        workerSnaps.forEach((wSnap) => {
          if (!wSnap.exists) return;
          const wData = wSnap.data() || {};
          if (wData.activeJobId === jobId || wData.status === 'BUSY') {
            t.update(wSnap.ref, {
              activeJobId: null,
              status: wData.isOnline ? 'ONLINE' : 'OFFLINE',
              updatedAt: now,
            });
          }
        });

        cancelSummary = {
          paymentId,
          totalAmount: Number(jobData.totalAmount) || 0,
          customerName: String(jobData.customerName || 'Customer'),
          workerIds: Array.from(workerSet),
          alreadyPaid,
        };
      });

      const summary = cancelSummary as {
        paymentId: string | null;
        totalAmount: number;
        customerName: string;
        workerIds: string[];
        alreadyPaid: boolean;
      } | null;

      if (summary?.workerIds?.length) {
        await Promise.all(
          summary.workerIds.map((wId) =>
            sendPushNotification(
              wId,
              'Booking Cancelled',
              `The customer cancelled job #${jobId.slice(0, 8)}. You are free to accept other jobs.`,
              { type: 'JOB_CANCELLED', jobId, link: '/become-a-worker/dashboard' }
            )
          )
        );
      }

      // Queue or trigger refund automatically when customer paid via Razorpay
      let refundStatus: string | null = null;
      if (summary?.alreadyPaid && summary.paymentId && summary.totalAmount > 0) {
        const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
        const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
        const existingRefund = await db
          .collection('refunds')
          .where('paymentId', '==', summary.paymentId)
          .limit(1)
          .get();

        if (existingRefund.empty) {
          let rzpRefundId: string | null = null;
          let rzpStatus = 'awaiting_admin_action';
          let docStatus: 'PENDING' | 'PROCESSING' | 'PROCESSED' = 'PENDING';

          if (keyId && keySecret) {
            try {
              const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
              const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${summary.paymentId}/refund`, {
                method: 'POST',
                headers: {
                  Authorization: `Basic ${credentials}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  amount: Math.round(summary.totalAmount * 100),
                  notes: { reason: reason || 'Cancelled by customer', jobId },
                }),
              });
              const rzpData = await rzpRes.json();
              if (rzpRes.ok && rzpData?.id) {
                rzpRefundId = rzpData.id;
                rzpStatus = rzpData.status || 'processed';
                docStatus = rzpData.status === 'processed' ? 'PROCESSED' : 'PROCESSING';
              }
            } catch (refundErr) {
              console.warn('[Cancel Refund] Auto Razorpay refund fell back to PENDING:', refundErr);
            }
          }

          await db.collection('refunds').add({
            razorpayRefundId: rzpRefundId,
            paymentId: summary.paymentId,
            jobId,
            customerId: uid,
            customerName: summary.customerName,
            workerId: summary.workerIds[0] || null,
            workerName: 'Unfulfilled / Cancelled',
            originalAmount: summary.totalAmount,
            refundAmount: summary.totalAmount,
            reason: reason || 'Cancelled by customer before work start',
            status: docStatus,
            razorpayStatus: rzpStatus,
            initiatedBy: 'customer_cancellation',
            initiatedAt: FieldValue.serverTimestamp(),
            processedAt: docStatus === 'PROCESSED' ? FieldValue.serverTimestamp() : null,
            failureReason: null,
          });

          if (docStatus !== 'PENDING') {
            await db.collection('payments').doc(summary.paymentId).update({
              status: 'REFUNDED',
              refundAmount: summary.totalAmount,
              updatedAt: FieldValue.serverTimestamp(),
            }).catch(() => {});
            await db.collection('jobs').doc(jobId).update({
              status: 'REFUNDED',
              paymentStatus: 'REFUNDED',
              updatedAt: FieldValue.serverTimestamp(),
            }).catch(() => {});
          }

          refundStatus = docStatus;
        }
      }

      await sendPushNotification(
        uid,
        summary?.alreadyPaid ? 'Booking Cancelled & Refund Queued 💸' : 'Booking Cancelled',
        summary?.alreadyPaid
          ? refundStatus && refundStatus !== 'PENDING'
            ? `Your ₹${summary.totalAmount} refund has been initiated via Razorpay.`
            : `Your booking was cancelled and ₹${summary.totalAmount} refund is queued for review.`
          : 'Your booking has been cancelled.',
        { type: 'JOB_CANCELLED', jobId, link: `/jobs/${jobId}` }
      );

      return NextResponse.json({ success: true, refundStatus });
    }

    // 6.85 Mark abandoned PAYMENT_PENDING order cancelled when user closes checkout modal
    if (action === 'abandonPendingOrder') {
      const { jobId } = data;
      if (!jobId) return NextResponse.json({ success: true });
      const jobRef = db.collection('jobs').doc(jobId);
      const jobSnap = await jobRef.get();
      if (jobSnap.exists && jobSnap.data()?.customerId === uid && jobSnap.data()?.status === 'PAYMENT_PENDING') {
        await jobRef.update({
          status: 'CANCELLED',
          paymentStatus: 'CANCELLED',
          cancelReason: 'Checkout dismissed before payment',
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      return NextResponse.json({ success: true });
    }

    // 6.9 Rate Job (customer or worker)
    if (action === 'rateJob') {
      const { jobId, rating, review, ratedBy } = data;
      const numRating = Math.round(Number(rating));
      if (!jobId || !Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
        throw new Error('Valid jobId and rating (1-5) are required.');
      }

      let ratedWorkerIds: string[] = [];
      let ratedCustomerId: string | null = null;

      await db.runTransaction(async (transaction) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const reviewerRef = db.collection('users').doc(uid);
        // Phase 1: Initial reads BEFORE any writes
        const [jobSnap, reviewerSnap] = await Promise.all([
          transaction.get(jobRef),
          transaction.get(reviewerRef),
        ]);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;

        if (jobData.status !== 'COMPLETED') {
          throw new Error('You can submit a rating only after the job is completed.');
        }

        const isCustomer = jobData.customerId === uid;
        const isWorker =
          jobData.workerIdAssigned === uid ||
          (Array.isArray(jobData.assignedWorkerIds) && jobData.assignedWorkerIds.includes(uid));
        if (!isCustomer && !isWorker) throw new Error('Unauthorized');

        if (ratedBy === 'customer' && isCustomer) {
          if (typeof jobData.customerRating === 'number' && jobData.customerRating >= 1) {
            throw new Error('You have already rated this job.');
          }
        } else if (ratedBy === 'worker' && isWorker) {
          if (typeof jobData.workerRating === 'number' && jobData.workerRating >= 1) {
            throw new Error('You have already rated this customer.');
          }
        } else {
          throw new Error('Unauthorized rating action');
        }

        ratedCustomerId = jobData.customerId || null;

        const targetWorkerIds: string[] =
          Array.isArray(jobData.assignedWorkerIds) && jobData.assignedWorkerIds.length > 0
            ? jobData.assignedWorkerIds
            : jobData.workerIdAssigned
              ? [jobData.workerIdAssigned]
              : [];

        // Phase 2: All remaining reads BEFORE any writes (Firestore strict rule)
        const workerRefs = targetWorkerIds.map((wId) => db.collection('workers').doc(wId));
        const customerRef = ratedCustomerId ? db.collection('users').doc(ratedCustomerId) : null;
        const [workerSnaps, customerSnap] = await Promise.all([
          ratedBy === 'customer' && workerRefs.length > 0
            ? Promise.all(workerRefs.map((ref) => transaction.get(ref)))
            : Promise.resolve([]),
          ratedBy === 'worker' && customerRef ? transaction.get(customerRef) : Promise.resolve(null),
        ]);

        const cleanReview = typeof review === 'string' ? review.trim().slice(0, 1000) : '';
        const reviewerName = String(
          reviewerSnap.data()?.name ||
            (ratedBy === 'customer' ? jobData.customerName : jobData.workerName) ||
            decodedToken.name ||
            (ratedBy === 'customer' ? 'Customer' : 'Worker')
        ).trim();

        // Phase 3: Writes only after ALL reads are done
        const updateData: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
        if (ratedBy === 'customer') {
          updateData.customerRating = numRating;
          updateData.customerReview = cleanReview;
        } else {
          updateData.workerRating = numRating;
          updateData.workerReview = cleanReview;
        }
        transaction.update(jobRef, updateData);

        if (ratedBy === 'customer' && workerSnaps.length > 0) {
          ratedWorkerIds = targetWorkerIds;
          workerSnaps.forEach((workerSnap, idx) => {
            const wId = targetWorkerIds[idx];
            const workerRef = workerRefs[idx];
            let revieweeName = String(jobData.workerName || 'Worker').trim();
            if (workerSnap.exists) {
              const wd = workerSnap.data()!;
              revieweeName = String(wd.name || revieweeName).trim();
              const oldCount = Number(wd.stats?.ratingCount ?? wd.ratingCount ?? 0);
              const oldAvg = Number(wd.stats?.averageRating ?? wd.averageRating ?? wd.rating ?? 0);
              const newCount = oldCount + 1;
              const newAvg = Math.round(((oldAvg * oldCount + numRating) / newCount) * 10) / 10;

              transaction.update(workerRef, {
                rating: newAvg,
                averageRating: newAvg,
                ratingCount: newCount,
                'stats.averageRating': newAvg,
                'stats.ratingCount': newCount,
                updatedAt: FieldValue.serverTimestamp(),
              });
            }

            const reviewRef = db.collection('reviews').doc(`${jobId}_c2w_${wId}`);
            transaction.set(reviewRef, {
              jobId,
              jobNumber: jobData.jobNumber || '',
              category: jobData.category || '',
              type: 'CUSTOMER_TO_WORKER',
              reviewerId: uid,
              reviewerName,
              revieweeId: wId,
              revieweeName,
              workerId: wId,
              customerId: ratedCustomerId,
              rating: numRating,
              comment: cleanReview,
              createdAt: FieldValue.serverTimestamp(),
            });
          });
        } else if (ratedBy === 'worker' && ratedCustomerId && customerRef) {
          const cName = String(
            customerSnap?.data()?.name || jobData.customerName || 'Customer'
          ).trim();
          if (customerSnap?.exists) {
            const cd = customerSnap.data() || {};
            const oldCount = Number(cd.stats?.ratingCount ?? cd.ratingCount ?? 0);
            const oldAvg = Number(cd.stats?.averageRating ?? cd.averageRating ?? cd.rating ?? 0);
            const newCount = oldCount + 1;
            const newAvg = Math.round(((oldAvg * oldCount + numRating) / newCount) * 10) / 10;

            transaction.update(customerRef, {
              rating: newAvg,
              'stats.averageRating': newAvg,
              'stats.ratingCount': newCount,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          const reviewRef = db.collection('reviews').doc(`${jobId}_w2c_${uid}`);
          transaction.set(reviewRef, {
            jobId,
            jobNumber: jobData.jobNumber || '',
            category: jobData.category || '',
            type: 'WORKER_TO_CUSTOMER',
            reviewerId: uid,
            reviewerName,
            revieweeId: ratedCustomerId,
            revieweeName: cName,
            customerId: ratedCustomerId,
            workerId: uid,
            rating: numRating,
            comment: cleanReview,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      });

      if (ratedBy === 'customer' && ratedWorkerIds.length > 0) {
        await Promise.all(
          ratedWorkerIds.map((wId) =>
            sendPushNotification(
              wId,
              `New ${numRating}★ Rating Received!`,
              review?.trim()
                ? `Customer rated you ${numRating}/5: "${review.trim()}"`
                : `A customer gave you a ${numRating}-star rating.`,
              { type: 'SYSTEM', jobId, link: '/become-a-worker/dashboard' }
            )
          )
        );
      } else if (ratedBy === 'worker' && ratedCustomerId) {
        await sendPushNotification(
          ratedCustomerId,
          'Worker Rated You',
          `Your worker gave a ${numRating}-star rating for the job.`,
          { type: 'SYSTEM', jobId, link: `/jobs/${jobId}` }
        );
      }

      return NextResponse.json({ success: true });
    }

    // 7. Verify Start OTP (Server Authoritative Time, per-worker isolated)
    if (action === 'verifyStartOtp') {
      const { jobId, otp } = data;
      const cleanOtp = String(otp || '').trim();
      if (!jobId || !cleanOtp) throw new Error('Job ID and Start OTP are required.');
      let startedAtDate: string | null = null;

      await db.runTransaction(async (transaction) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const secretsRef = jobRef.collection('private').doc('secrets');
        const [jobSnap, assignmentDoc, secretsSnap] = await Promise.all([
          transaction.get(jobRef),
          findAssignmentDoc(db, jobId, uid, transaction),
          transaction.get(secretsRef),
        ]);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;
        const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};

        const requiredWorkers = jobData.requiredWorkers || 1;
        const assignedWorkerIds = jobData.assignedWorkerIds || [];
        const refundedAllocations = jobData.refundedAllocations || 0;

        if (
          assignedWorkerIds.length + refundedAllocations < requiredWorkers ||
          !['FULLY_ASSIGNED', 'WORKER_ARRIVED', 'IN_PROGRESS'].includes(jobData.status)
        ) {
          throw new Error(
            'Cannot start job until all required workers have been assigned or unfulfilled slots resolved.'
          );
        }

        if (assignmentDoc) {
          const assignmentData = assignmentDoc.data() || {};
          const expectedStartOtp = String(
            secretsData.otp || assignmentData.startOtp || jobData.otp || ''
          ).trim();
          if (!expectedStartOtp || expectedStartOtp !== cleanOtp) {
            throw new Error('Invalid Start OTP');
          }
          if (assignmentData.status === 'IN_PROGRESS') throw new Error('You have already started this job.');
          if (assignmentData.status !== 'ASSIGNED') throw new Error('Your assignment is not in ASSIGNED state.');

          const now = FieldValue.serverTimestamp();
          transaction.update(assignmentDoc.ref, {
            status: 'IN_PROGRESS',
            startedAt: now,
          });

          const jobUpdate: Record<string, any> = {
            status: 'IN_PROGRESS',
            updatedAt: now,
          };
          if (!jobData.jobStartedAt) {
            jobUpdate.jobStartedAt = now;
            jobUpdate.startedAt = now;
          }

          transaction.update(jobRef, jobUpdate);
          startedAtDate = new Date().toISOString();
        } else {
          const isLegacyAssigned =
            jobData.workerIdAssigned === uid || (Array.isArray(assignedWorkerIds) && assignedWorkerIds.includes(uid));
          if (!isLegacyAssigned) throw new Error('Unauthorized: you are not assigned to this job.');
          const expectedStartOtp = String(secretsData.otp || jobData.otp || '').trim();
          if (!expectedStartOtp || expectedStartOtp !== cleanOtp) throw new Error('Invalid Start OTP');
          if (jobData.status === 'IN_PROGRESS') throw new Error('Job already started');

          const now = FieldValue.serverTimestamp();
          transaction.update(jobRef, {
            status: 'IN_PROGRESS',
            startedAt: now,
            jobStartedAt: now,
            startOtpVerifiedAt: now,
            updatedAt: now,
          });
          startedAtDate = new Date().toISOString();
        }
      });

      const jobDoc = await db.collection('jobs').doc(jobId).get();
      if (jobDoc.exists && jobDoc.data()?.customerId) {
        await sendPushNotification(
          jobDoc.data()!.customerId,
          'Job Started',
          'A worker has officially started the job.',
          { type: 'JOB_UPDATE', jobId, link: `/jobs/${jobId}` }
        );
      }

      return NextResponse.json({ success: true, startedAt: startedAtDate });
    }

    // 8. Verify End OTP (Server Authoritative Time, per-worker isolated)
    if (action === 'verifyEndOtp') {
      const { jobId, endOtp } = data;
      const cleanEndOtp = String(endOtp || '').trim();
      if (!jobId || !cleanEndOtp) throw new Error('Job ID and End OTP are required.');
      const commissionRate = await getCommissionRate(db);
      let responseData: Record<string, any> = {};
      let completedWorkerId: string | null = null;
      let creditedNetAmount = 0;

      await db.runTransaction(async (transaction) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const secretsRef = jobRef.collection('private').doc('secrets');
        const allAssignmentsQuery = db.collection('job_assignments').where('jobId', '==', jobId);
        const workerSelfRef = db.collection('workers').doc(uid);
        const [jobSnap, secretsSnap, assignmentDoc, allAssignmentsSnap, selfWorkerSnap] = await Promise.all([
          transaction.get(jobRef),
          transaction.get(secretsRef),
          findAssignmentDoc(db, jobId, uid, transaction),
          transaction.get(allAssignmentsQuery),
          transaction.get(workerSelfRef),
        ]);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;
        const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};

        if (assignmentDoc) {
          const assignmentData = assignmentDoc.data() || {};
          const expectedEndOtp = String(
            secretsData.endOtp || assignmentData.endOtp || jobData.endOtp || ''
          ).trim();
          if (!expectedEndOtp || expectedEndOtp !== cleanEndOtp) {
            throw new Error('Invalid End OTP');
          }
          if (assignmentData.status !== 'IN_PROGRESS') throw new Error('Your assignment is not in progress.');

          const now = FieldValue.serverTimestamp();
          const startedAt = assignmentData.startedAt?.toDate
            ? assignmentData.startedAt.toDate()
            : new Date();
          const elapsedMs = Date.now() - startedAt.getTime();
          const totalMinutes = Math.max(1, Math.ceil(elapsedMs / 60000));

          const isOnline = selfWorkerSnap.data()?.isOnline || false;
          completedWorkerId = assignmentData.workerId || uid;
          const resolvedFin = resolveAssignmentFinancials(assignmentData, commissionRate);
          creditedNetAmount = resolvedFin.netAmount;

          const activeAssignments = allAssignmentsSnap.docs.filter((d) => {
            const st = d.data().status;
            return st !== 'CANCELLED' && st !== 'WORKER_NO_SHOW';
          });
          const isAllCompleted = activeAssignments.every(
            (d) => d.id === assignmentDoc.id || d.data().status === 'COMPLETED'
          );

          transaction.update(assignmentDoc.ref, {
            status: 'COMPLETED',
            completedAt: now,
            totalMinutes,
            commissionAmount: resolvedFin.commissionAmount,
            netWorkerAmount: resolvedFin.netAmount,
            commissionRatePercent: resolvedFin.commissionPercent,
          });

          if (selfWorkerSnap.exists) {
            transaction.update(workerSelfRef, {
              status: isOnline ? 'ONLINE' : 'OFFLINE',
              activeJobId: null,
              totalJobs: FieldValue.increment(1),
              'stats.completedJobs': FieldValue.increment(1),
              'stats.totalEarnings': FieldValue.increment(creditedNetAmount),
              updatedAt: now,
            });
          }

          if (isAllCompleted && activeAssignments.length > 0) {
            transaction.update(jobRef, {
              status: 'COMPLETED',
              completedAt: now,
              totalMinutes,
              updatedAt: now,
            });
          }

          responseData = {
            success: true,
            totalMinutes,
            totalAmount: resolvedFin.grossAmount,
            commissionAmount: resolvedFin.commissionAmount,
            netAmount: creditedNetAmount,
            commissionPercent: resolvedFin.commissionPercent,
          };
        } else {
          const isLegacyAssigned =
            jobData.workerIdAssigned === uid ||
            (Array.isArray(jobData.assignedWorkerIds) && jobData.assignedWorkerIds.includes(uid));
          if (!isLegacyAssigned) throw new Error('Unauthorized: you are not assigned to this job.');
          const expectedLegacyEndOtp = String(secretsData.endOtp || jobData.endOtp || '').trim();
          if (!expectedLegacyEndOtp || expectedLegacyEndOtp !== cleanEndOtp) throw new Error('Invalid End OTP');
          if (jobData.status !== 'IN_PROGRESS') throw new Error('Job is not in progress');

          const targetWorkerId = jobData.workerIdAssigned || uid;
          const useSelf = targetWorkerId === uid;
          const workerRef = db.collection('workers').doc(targetWorkerId);
          const workerSnap = useSelf ? selfWorkerSnap : await transaction.get(workerRef);

          const now = FieldValue.serverTimestamp();
          const startedAt = jobData.startedAt?.toDate ? jobData.startedAt.toDate() : new Date();
          const elapsedMs = Date.now() - startedAt.getTime();
          const totalMinutes = Math.max(1, Math.ceil(elapsedMs / 60000));
          const totalAmount = Number(jobData.totalAmount) || 0;
          const appliedRate =
            typeof jobData.commissionRatePercent === 'number'
              ? jobData.commissionRatePercent / 100
              : commissionRate;
          const split = calculateCommissionSplit(totalAmount, appliedRate);

          transaction.update(jobRef, {
            status: 'COMPLETED',
            completedAt: now,
            endOtpVerifiedAt: now,
            totalMinutes,
            commissionRatePercent: roundRupees(appliedRate * 100),
            updatedAt: now,
          });

          if (workerSnap.exists) {
            const isOnline = workerSnap.data()?.isOnline || false;
            completedWorkerId = targetWorkerId;
            creditedNetAmount = split.netWorkerAmount;

            transaction.update(workerRef, {
              status: isOnline ? 'ONLINE' : 'OFFLINE',
              activeJobId: null,
              totalJobs: FieldValue.increment(1),
              'stats.completedJobs': FieldValue.increment(1),
              'stats.totalEarnings': FieldValue.increment(creditedNetAmount),
              updatedAt: now,
            });
          }

          responseData = {
            success: true,
            totalMinutes,
            totalAmount: split.grossAmount,
            commissionAmount: split.commissionAmount,
            netAmount: split.netWorkerAmount,
            commissionPercent: roundRupees(appliedRate * 100),
          };
        }
      });

      const jobDoc = await db.collection('jobs').doc(jobId).get();
      if (jobDoc.exists && jobDoc.data()?.customerId) {
        await sendPushNotification(
          jobDoc.data()!.customerId,
          'Job Completed 🎉',
          'A worker has completed their assignment. Please share your star rating!',
          { type: 'JOB_COMPLETED', jobId, link: `/jobs/${jobId}` }
        );
      }
      if (completedWorkerId) {
        await sendPushNotification(
          completedWorkerId,
          `Work Completed! ₹${creditedNetAmount} Credited 💰`,
          `Great work! ₹${creditedNetAmount} has been added to your withdrawable wallet.`,
          { type: 'PAYMENT_RECEIVED', jobId, link: '/become-a-worker/dashboard' }
        );
      }

      return NextResponse.json(responseData);
    }

    // 8.9 Update Worker Payout Details (UPI / Bank)
    if (action === 'updateWorkerPayoutDetails') {
      const payoutMethod = data.payoutMethod === 'BANK' ? 'BANK' : 'UPI';
      const upiId = typeof data.upiId === 'string' ? data.upiId.trim() : '';
      const accountHolderName = typeof data.accountHolderName === 'string' ? data.accountHolderName.trim() : '';
      const bankAccountNumber = typeof data.bankAccountNumber === 'string' ? data.bankAccountNumber.trim() : '';
      const ifscCode = typeof data.ifscCode === 'string' ? data.ifscCode.trim().toUpperCase() : '';

      if (payoutMethod === 'UPI') {
        if (!upiId || !upiId.includes('@') || upiId.length < 5) {
          throw new Error('Please enter a valid UPI ID (e.g. name@upi or mobile@ybl).');
        }
      } else {
        if (!bankAccountNumber || bankAccountNumber.length < 8 || !ifscCode || ifscCode.length < 8) {
          throw new Error('Please enter a valid Bank Account number and IFSC code.');
        }
      }

      const workerRef = db.collection('workers').doc(uid);
      const workerSnap = await workerRef.get();
      if (!workerSnap.exists) throw new Error('Worker profile not found.');

      const payoutDetails = {
        payoutMethod,
        upiId: upiId || null,
        accountHolderName: accountHolderName || workerSnap.data()?.name || null,
        bankAccountNumber: bankAccountNumber || null,
        ifscCode: ifscCode || null,
        updatedAt: new Date().toISOString(),
      };

      await workerRef.update({
        payoutDetails,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ success: true, payoutDetails });
    }

    // 9. Get Worker Wallet & History
    if (action === 'getWorkerWallet') {
      const commissionRate = await getCommissionRate(db);
      const [assignmentsSnap, legacyJobsSnap, payoutsSnap, workerSnap] = await Promise.all([
        db
          .collection('job_assignments')
          .where('workerId', '==', uid)
          .where('status', '==', 'COMPLETED')
          .get(),
        db
          .collection('jobs')
          .where('workerIdAssigned', '==', uid)
          .where('status', '==', 'COMPLETED')
          .get(),
        db.collection('payouts').where('workerId', '==', uid).get(),
        db.collection('workers').doc(uid).get(),
      ]);

      let grossEarnings = 0;
      let totalCommissionDeducted = 0;
      let totalEarnings = 0;
      let totalWithdrawn = 0;
      let pendingWithdrawals = 0;
      const history: any[] = [];
      const handledJobIds = new Set<string>();

      assignmentsSnap.forEach((doc) => {
        const d = doc.data();
        handledJobIds.add(d.jobId);
        const fin = resolveAssignmentFinancials(d, commissionRate);
        grossEarnings = roundRupees(grossEarnings + fin.grossAmount);
        totalCommissionDeducted = roundRupees(totalCommissionDeducted + fin.commissionAmount);
        totalEarnings = roundRupees(totalEarnings + fin.netAmount);
        history.push({
          id: doc.id,
          type: 'EARNING',
          jobId: d.jobId,
          grossAmount: fin.grossAmount,
          commissionAmount: fin.commissionAmount,
          commissionPercent: fin.commissionPercent,
          amount: fin.netAmount,
          date: d.completedAt?.toDate ? d.completedAt.toDate() : new Date(),
          status: 'COMPLETED',
          isLegacy: false,
        });
      });

      legacyJobsSnap.forEach((doc) => {
        if (handledJobIds.has(doc.id)) return;
        const d = doc.data();
        const appliedRate =
          typeof d.commissionRatePercent === 'number'
            ? d.commissionRatePercent / 100
            : commissionRate;
        const split = calculateCommissionSplit(Number(d.totalAmount) || 0, appliedRate);
        grossEarnings = roundRupees(grossEarnings + split.grossAmount);
        totalCommissionDeducted = roundRupees(totalCommissionDeducted + split.commissionAmount);
        totalEarnings = roundRupees(totalEarnings + split.netWorkerAmount);
        history.push({
          id: doc.id,
          type: 'EARNING',
          jobId: doc.id,
          grossAmount: split.grossAmount,
          commissionAmount: split.commissionAmount,
          commissionPercent: roundRupees(appliedRate * 100),
          amount: split.netWorkerAmount,
          date: d.completedAt?.toDate ? d.completedAt.toDate() : new Date(),
          status: 'COMPLETED',
          isLegacy: true,
          jobNumber: d.jobNumber,
        });
      });

      payoutsSnap.forEach((doc) => {
        const d = doc.data();
        const amount = roundRupees(Number(d.workerPayable ?? d.grossAmount ?? 0));
        if (d.payoutStatus === 'PAID') {
          totalWithdrawn = roundRupees(totalWithdrawn + amount);
        } else if (['PENDING', 'APPROVED', 'PROCESSING'].includes(d.payoutStatus)) {
          pendingWithdrawals = roundRupees(pendingWithdrawals + amount);
        }
        history.push({
          id: doc.id,
          type: 'WITHDRAWAL',
          amount,
          date: d.createdAt?.toDate ? d.createdAt.toDate() : new Date(),
          status: d.payoutStatus,
          payoutReference: d.payoutReference || null,
          notes: d.notes || null,
          payoutDestination: d.upiId || d.payoutDestination || null,
        });
      });

      const currentBalance = roundRupees(Math.max(0, totalEarnings - totalWithdrawn - pendingWithdrawals));
      history.sort((a, b) => b.date.getTime() - a.date.getTime());

      return NextResponse.json({
        success: true,
        commissionPercent: roundRupees(commissionRate * 100),
        grossEarnings,
        totalCommissionDeducted,
        totalEarnings,
        totalWithdrawn,
        pendingWithdrawals,
        currentBalance,
        payoutDetails: workerSnap.exists ? workerSnap.data()?.payoutDetails || null : null,
        history,
      });
    }

    // 10. Request Withdrawal
    if (action === 'requestWithdrawal') {
      const { amount, upiId: reqUpi, bankDetails: reqBank } = data;
      const commissionRate = await getCommissionRate(db);
      let withdrawalSubmittedAmt = 0;
      let withdrawalDestLabel = '';

      await db.runTransaction(async (transaction) => {
        const [assignmentsSnap, legacyJobsSnap, payoutsSnap, workerSnap] = await Promise.all([
          transaction.get(
            db
              .collection('job_assignments')
              .where('workerId', '==', uid)
              .where('status', '==', 'COMPLETED')
          ),
          transaction.get(
            db
              .collection('jobs')
              .where('workerIdAssigned', '==', uid)
              .where('status', '==', 'COMPLETED')
          ),
          transaction.get(db.collection('payouts').where('workerId', '==', uid)),
          transaction.get(db.collection('workers').doc(uid)),
        ]);

        let totalEarnings = 0;
        let totalWithdrawnAndPending = 0;
        const handledJobIds = new Set<string>();

        assignmentsSnap.forEach((doc) => {
          const d = doc.data();
          handledJobIds.add(d.jobId);
          totalEarnings = roundRupees(totalEarnings + resolveAssignmentFinancials(d, commissionRate).netAmount);
        });

        legacyJobsSnap.forEach((doc) => {
          if (handledJobIds.has(doc.id)) return;
          const d = doc.data();
          const appliedRate =
            typeof d.commissionRatePercent === 'number'
              ? d.commissionRatePercent / 100
              : commissionRate;
          totalEarnings = roundRupees(
            totalEarnings + calculateCommissionSplit(Number(d.totalAmount) || 0, appliedRate).netWorkerAmount
          );
        });

        payoutsSnap.forEach((doc) => {
          const d = doc.data();
          if (['PAID', 'PENDING', 'APPROVED', 'PROCESSING'].includes(d.payoutStatus)) {
            totalWithdrawnAndPending = roundRupees(
              totalWithdrawnAndPending + Number(d.workerPayable ?? d.grossAmount ?? 0)
            );
          }
        });

        const currentBalance = roundRupees(Math.max(0, totalEarnings - totalWithdrawnAndPending));
        const requestedAmount = roundRupees(
          amount !== undefined && amount !== null ? Number(amount) : currentBalance
        );

        if (!Number.isFinite(requestedAmount) || currentBalance <= 0 || requestedAmount <= 0) {
          throw new Error('Insufficient balance.');
        }
        if (requestedAmount > currentBalance) {
          throw new Error(`Cannot withdraw more than current balance (₹${currentBalance}).`);
        }
        if (requestedAmount < 100) {
          throw new Error('Minimum withdrawal amount is ₹100');
        }

        const wData = workerSnap.data() || {};
        const savedDetails = wData.payoutDetails || {};
        const resolvedUpi = String(reqUpi || savedDetails.upiId || '').trim();
        const resolvedBank = reqBank?.accountNumber
          ? reqBank
          : savedDetails.bankAccountNumber
          ? {
              accountHolderName: savedDetails.accountHolderName || wData.name || 'Worker',
              accountNumber: savedDetails.bankAccountNumber,
              ifsc: savedDetails.ifscCode,
            }
          : null;

        if ((!resolvedUpi || !resolvedUpi.includes('@')) && !(resolvedBank?.accountNumber && resolvedBank?.ifsc)) {
          throw new Error('Please save your UPI ID or Bank Account details before requesting withdrawal.');
        }

        const payoutDestination = resolvedUpi
          ? `UPI: ${resolvedUpi}`
          : `Bank: ${resolvedBank!.accountNumber} (${resolvedBank!.ifsc})`;

        if (reqUpi && resolvedUpi) {
          transaction.update(db.collection('workers').doc(uid), {
            payoutDetails: {
              ...savedDetails,
              payoutMethod: 'UPI',
              upiId: resolvedUpi,
              updatedAt: new Date().toISOString(),
            },
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        withdrawalSubmittedAmt = requestedAmount;
        withdrawalDestLabel = payoutDestination;

        const payoutRef = db.collection('payouts').doc();
        transaction.set(payoutRef, {
          workerId: uid,
          workerName: wData.name || 'Worker',
          workerPhone: wData.phone || null,
          grossAmount: requestedAmount,
          workerPayable: requestedAmount,
          netAmount: requestedAmount,
          platformCommission: 0,
          platformFee: 0,
          payoutStatus: 'PENDING',
          payoutMethod: resolvedUpi ? 'UPI' : 'BANK_TRANSFER',
          upiId: resolvedUpi || null,
          bankDetails: resolvedBank || null,
          payoutDestination,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      await sendPushNotification(
        uid,
        'Withdrawal Request Submitted 💸',
        `Your request for ₹${withdrawalSubmittedAmt} (${withdrawalDestLabel}) has been sent to Admin.`,
        { type: 'SYSTEM', link: '/become-a-worker/dashboard' }
      );

      return NextResponse.json({ success: true, message: 'Withdrawal requested successfully.' });
    }

    // 11. Cancellations & Refunds
    if (action === 'cancelWorkerAssignment') {
      const { jobId, reason } = data;
      const workerId = uid;
      if (!jobId) throw new Error('Missing parameters');
      let customerToNotify: string | null = null;
      let catLabel = 'job';
      let releasedSelfBooking = false;
      let redispatchPayload: {
        category: string;
        district: string;
        scheduleType: string | null;
        scheduleLabel: string | null;
        lat: number | null;
        lng: number | null;
      } | null = null;

      await db.runTransaction(async (t) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const workerRef = db.collection('workers').doc(workerId);
        // All transaction reads MUST be executed before any writes
        const [jobSnap, workerSnap, assignSnap] = await Promise.all([
          t.get(jobRef),
          t.get(workerRef),
          findAssignmentDoc(db, jobId, workerId, t),
        ]);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;
        customerToNotify = jobData.customerId || null;
        catLabel = jobData.category || 'job';
        const isSelfBookedEscape = jobData.customerId === workerId;
        releasedSelfBooking = isSelfBookedEscape;

        if (!isSelfBookedEscape && jobData.workerIdAssigned && !jobData.assignedWorkerIds) {
          throw new Error('Legacy job cancellation is not supported here.');
        }

        if (!assignSnap && !isSelfBookedEscape) {
          throw new Error('Assignment not found');
        }
        const assignData = assignSnap?.data();

        if (!isSelfBookedEscape && assignData?.status !== 'ASSIGNED') {
          throw new Error('Can only cancel before starting');
        }

        if (assignSnap) {
          t.update(assignSnap.ref, {
            status: 'CANCELLED',
            cancelledAt: FieldValue.serverTimestamp(),
            cancelReason:
              reason || (isSelfBookedEscape ? 'Self-booked test assignment released' : 'Worker cancelled'),
          });
        }

        const existingAssigned: string[] = Array.isArray(jobData.assignedWorkerIds)
          ? jobData.assignedWorkerIds
          : [];
        const newAssigned = existingAssigned.filter((id: string) => id !== workerId);

        if (isSelfBookedEscape) {
          if (newAssigned.length === 0) {
            t.update(jobRef, {
              assignedWorkerIds: [],
              workerIdAssigned: null,
              workerName: null,
              jobStartedAt: null,
              startedAt: null,
              status: 'FINDING_WORKERS',
              updatedAt: FieldValue.serverTimestamp(),
            });
            const jobCoords = parseLatLng(jobData.location || jobData);
            redispatchPayload = {
              category: jobData.category || '',
              district: jobData.location?.district || '',
              scheduleType: jobData.scheduleType || null,
              scheduleLabel: jobData.scheduleLabel || null,
              lat: jobCoords?.lat ?? null,
              lng: jobCoords?.lng ?? null,
            };
          } else {
            t.update(jobRef, {
              assignedWorkerIds: newAssigned,
              workerIdAssigned: newAssigned[0],
              status: 'WORKER_ASSIGNED',
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        } else {
          t.update(jobRef, {
            assignedWorkerIds: newAssigned,
            status: 'NEEDS_RESOLUTION',
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        if (workerSnap.exists) {
          t.update(workerRef, {
            status: workerSnap.data()?.isOnline ? 'ONLINE' : 'OFFLINE',
            activeJobId: null,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        t.set(db.collection('audit_logs').doc(), {
          action: isSelfBookedEscape ? 'SELF_ASSIGNMENT_RELEASED' : 'WORKER_CANCELLED_ASSIGNMENT',
          adminId: uid,
          actorId: uid,
          targetId: jobId,
          targetType: 'job',
          type: isSelfBookedEscape ? 'self_assignment_released' : 'worker_cancelled',
          jobId,
          assignmentId: assignSnap?.id || null,
          workerId,
          actor: uid,
          timestamp: FieldValue.serverTimestamp(),
        });
      });

      if (releasedSelfBooking && redispatchPayload && (redispatchPayload as any).category) {
        const rp = redispatchPayload as any;
        await dispatchJobGeoNotifications({
          db,
          jobId,
          category: rp.category,
          district: rp.district,
          scheduleType: rp.scheduleType,
          scheduleLabel: rp.scheduleLabel,
          latitude: rp.lat,
          longitude: rp.lng,
          excludeWorkerIds: [workerId],
          forceExpand: true,
        });
      } else if (!releasedSelfBooking && customerToNotify) {
        await sendPushNotification(
          customerToNotify,
          'Worker Cancelled Assignment ⚠️',
          `The assigned worker cancelled your ${catLabel} booking. Tap to request a replacement worker or instant refund.`,
          { type: 'JOB_CANCELLED', jobId, link: `/jobs/${jobId}` }
        );
      }

      return NextResponse.json({ success: true, releasedSelfBooking });
    }

    if (action === 'reportNoShow') {
      const { jobId, workerId } = data;
      if (!jobId || !workerId) throw new Error('Missing parameters');

      await db.runTransaction(async (t) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const jobSnap = await t.get(jobRef);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;

        if (jobData.customerId !== uid) throw new Error('Unauthorized');
        if (jobData.workerIdAssigned && !jobData.assignedWorkerIds) {
          throw new Error('Legacy job handling is separate.');
        }

        const assignSnap = await findAssignmentDoc(db, jobId, workerId, t);
        if (!assignSnap) throw new Error('Assignment not found');
        const assignData = assignSnap.data();

        if (assignData?.status !== 'ASSIGNED') {
          throw new Error('Can only report NO_SHOW before starting');
        }

        t.update(assignSnap.ref, {
          status: 'WORKER_NO_SHOW',
          resolvedAt: FieldValue.serverTimestamp(),
        });

        const newAssigned = (jobData.assignedWorkerIds || []).filter((id: string) => id !== workerId);
        t.update(jobRef, {
          assignedWorkerIds: newAssigned,
          status: 'NEEDS_RESOLUTION',
          updatedAt: FieldValue.serverTimestamp(),
        });

        t.set(db.collection('audit_logs').doc(), {
          action: 'WORKER_NO_SHOW_REPORTED',
          adminId: uid,
          actorId: uid,
          targetId: jobId,
          targetType: 'job',
          type: 'worker_no_show',
          jobId,
          assignmentId: assignSnap.id,
          workerId,
          actor: uid,
          timestamp: FieldValue.serverTimestamp(),
        });
      });

      await Promise.all([
        sendPushNotification(
          workerId,
          'No-Show Reported ⚠️',
          `Customer marked job #${jobId.slice(0, 8)} as No-Show before start.`,
          { type: 'JOB_CANCELLED', jobId, link: '/become-a-worker/dashboard' }
        ),
        sendPushNotification(
          uid,
          'No-Show Recorded',
          'You can choose a replacement worker or request a refund from My Bookings.',
          { type: 'JOB_UPDATE', jobId, link: `/jobs/${jobId}` }
        ),
      ]);

      return NextResponse.json({ success: true });
    }

    if (action === 'reportMidJobAbandonment') {
      const { jobId, workerId } = data;
      if (!jobId || !workerId) throw new Error('Missing parameters');

      await db.runTransaction(async (t) => {
        const jobRef = db.collection('jobs').doc(jobId);
        const jobSnap = await t.get(jobRef);
        if (!jobSnap.exists) throw new Error('Job not found');
        const jobData = jobSnap.data()!;
        if (jobData.customerId !== uid) throw new Error('Unauthorized');

        const assignSnap = await findAssignmentDoc(db, jobId, workerId, t);
        if (!assignSnap) throw new Error('Assignment not found');

        t.update(assignSnap.ref, {
          status: 'ABANDONED',
          resolutionType: 'DISPUTED',
          abandonedAt: FieldValue.serverTimestamp(),
        });

        t.update(jobRef, {
          status: 'DISPUTED',
          updatedAt: FieldValue.serverTimestamp(),
        });

        t.set(db.collection('audit_logs').doc(), {
          action: 'MID_JOB_ABANDONMENT_REPORTED',
          adminId: uid,
          actorId: uid,
          targetId: jobId,
          targetType: 'job',
          type: 'mid_job_abandonment_reported',
          jobId,
          assignmentId: assignSnap.id,
          workerId,
          actor: uid,
          timestamp: FieldValue.serverTimestamp(),
        });
      });

      await sendPushNotification(
        workerId,
        'Dispute Opened on Active Job ⚠️',
        `Customer reported mid-job abandonment on #${jobId.slice(0, 8)}. Admin will review.`,
        { type: 'SYSTEM', jobId, link: '/become-a-worker/dashboard' }
      );

      return NextResponse.json({ success: true });
    }

    if (action === 'resolveCancellation') {
      const { jobId, workerId, action: resolveAction } = data;
      if (!jobId || !workerId || !resolveAction) throw new Error('Missing parameters');

      const jobRef = db.collection('jobs').doc(jobId);

      if (resolveAction === 'replace') {
        let replaceCategory = '';
        let replaceDistrict = '';
        let replaceScheduleType: string | null = null;
        let replaceScheduleLabel: string | null = null;
        let replaceCoords: { lat: number; lng: number } | null = null;
        await db.runTransaction(async (t) => {
          const jobSnap = await t.get(jobRef);
          if (!jobSnap.exists) throw new Error('Job not found');
          const jData = jobSnap.data()!;
          if (jData.customerId !== uid) throw new Error('Unauthorized');
          replaceCategory = jData.category || '';
          replaceDistrict = jData.location?.district || '';
          replaceScheduleType = jData.scheduleType || null;
          replaceScheduleLabel = jData.scheduleLabel || null;
          replaceCoords = parseLatLng(jData.location || jData);

          const assignSnap = await findAssignmentDoc(db, jobId, workerId, t);
          if (!assignSnap) throw new Error('Assignment not found');

          t.update(assignSnap.ref, {
            resolutionType: 'REPLACED',
            resolvedAt: FieldValue.serverTimestamp(),
          });
          t.update(jobRef, { status: 'FINDING_WORKERS', updatedAt: FieldValue.serverTimestamp() });

          t.set(db.collection('audit_logs').doc(), {
            action: 'REPLACEMENT_WORKER_REQUESTED',
            adminId: uid,
            actorId: uid,
            targetId: jobId,
            targetType: 'job',
            type: 'replacement_requested',
            jobId,
            assignmentId: assignSnap.id,
            timestamp: FieldValue.serverTimestamp(),
          });
        });

        if (replaceCategory) {
          await dispatchJobGeoNotifications({
            db,
            jobId,
            category: replaceCategory,
            district: replaceDistrict,
            scheduleType: replaceScheduleType,
            scheduleLabel: replaceScheduleLabel,
            latitude: (replaceCoords as any)?.lat ?? null,
            longitude: (replaceCoords as any)?.lng ?? null,
            excludeWorkerIds: [workerId, uid],
            forceExpand: true,
          });
        }
        await sendPushNotification(
          uid,
          'Searching Replacement Worker 🔍',
          `Nearby ${replaceCategory || 'service'} workers are being alerted now.`,
          { type: 'JOB_UPDATE', jobId, link: `/jobs/${jobId}` }
        );
        return NextResponse.json({ success: true });
      }

      if (resolveAction === 'refund') {
        let paymentDocRef: FirebaseFirestore.DocumentReference | null = null;
        let assignDocRef: FirebaseFirestore.DocumentReference | null = null;
        let assignDocId = `${jobId}_${workerId}`;
        let amountToRefund = 0;
        let pId = '';

        await db.runTransaction(async (t) => {
          const jobSnap = await t.get(jobRef);
          if (!jobSnap.exists) throw new Error('Job not found');
          if (jobSnap.data()?.customerId !== uid) throw new Error('Unauthorized');

          const assignSnap = await findAssignmentDoc(db, jobId, workerId, t);
          if (!assignSnap) throw new Error('Assignment not found');
          assignDocRef = assignSnap.ref;
          assignDocId = assignSnap.id;
          const assignData = assignSnap.data();

          if (assignData?.refundStatus === 'PROCESSING' || assignData?.refundStatus === 'REFUNDED') {
            throw new Error('Refund already processing or completed.');
          }

          amountToRefund = assignData?.grossWorkerAmount || 0;

          const paymentsSnap = await t.get(db.collection('payments').where('jobId', '==', jobId));
          if (paymentsSnap.empty) throw new Error('Payment record not found');

          paymentDocRef = paymentsSnap.docs[0].ref;
          const paymentData = paymentsSnap.docs[0].data();
          pId = paymentData?.gatewayTransactionId || paymentData?.paymentId || paymentsSnap.docs[0].id;

          const currentRefunded = paymentData?.amountRefunded || paymentData?.refundAmount || 0;
          const maxRefundable = paymentData?.grossAmount ?? paymentData?.amount ?? 0;

          if (currentRefunded + amountToRefund > maxRefundable) {
            throw new Error('Refund amount exceeds refundable balance');
          }

          t.update(assignDocRef, { refundStatus: 'PROCESSING' });
          t.set(db.collection('refund_operations').doc(assignDocId), {
            assignmentId: assignDocId,
            jobId,
            paymentId: pId,
            expectedAmount: amountToRefund,
            status: 'PROCESSING',
            createdAt: FieldValue.serverTimestamp(),
          });
        });

        let rzpRefundId = '';
        try {
          if (!pId || pId.startsWith('mock_') || pId.startsWith('pay_simulated')) {
            throw new Error('Cannot refund simulated/mock payment via gateway');
          }
          const Razorpay = (await import('razorpay')).default;
          const rzp = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID || '',
            key_secret: process.env.RAZORPAY_KEY_SECRET || '',
          });

          const rzpResponse = await rzp.payments.refund(pId, {
            amount: Math.round(amountToRefund * 100),
          });
          rzpRefundId = rzpResponse.id;
        } catch (e: any) {
          console.error('Razorpay refund error', e);
          if (assignDocRef) await (assignDocRef as FirebaseFirestore.DocumentReference).update({ refundStatus: 'FAILED' });
          await db.collection('refund_operations').doc(assignDocId).update({ status: 'FAILED' });
          throw new Error('Payment gateway refund failed: ' + e.message);
        }

        await db.runTransaction(async (t) => {
          const jobSnap = await t.get(jobRef);
          const pSnap = await t.get(paymentDocRef!);
          const currentRefunds = pSnap.data()?.refunds || [];
          const currentRefunded = pSnap.data()?.amountRefunded || pSnap.data()?.refundAmount || 0;
          const grossAmt = pSnap.data()?.grossAmount ?? pSnap.data()?.amount ?? 0;
          const nextRefundTotal = currentRefunded + amountToRefund;

          t.update(paymentDocRef!, {
            amountRefunded: nextRefundTotal,
            refundAmount: nextRefundTotal,
            status: nextRefundTotal >= grossAmt ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
            refunds: [
              ...currentRefunds,
              {
                refundId: rzpRefundId,
                amount: amountToRefund,
                reason: 'Unfulfilled Worker Slot',
                status: 'SUCCESS',
                createdAt: new Date().toISOString(),
                assignmentId: assignDocId,
              },
            ],
            updatedAt: FieldValue.serverTimestamp(),
          });

          t.update(assignDocRef!, {
            refundStatus: 'REFUNDED',
            resolutionType: 'REFUNDED',
            resolvedAt: FieldValue.serverTimestamp(),
          });

          const rAlloc = (jobSnap.data()?.refundedAllocations || 0) + 1;
          const rAmt = (jobSnap.data()?.refundedAmount || 0) + amountToRefund;
          const reqWorkers = jobSnap.data()?.requiredWorkers || 1;
          const assigned = Array.isArray(jobSnap.data()?.assignedWorkerIds)
            ? jobSnap.data()!.assignedWorkerIds
            : [];
          const activeCount = assigned.length;
          const allHandled = activeCount + rAlloc >= reqWorkers;
          const existingJobStatus = String(jobSnap.data()?.status || '');
          const newStatus =
            activeCount === 0 && allHandled
              ? 'REFUNDED'
              : activeCount > 0 && existingJobStatus === 'IN_PROGRESS'
                ? 'IN_PROGRESS'
                : allHandled
                  ? 'FULLY_ASSIGNED'
                  : 'FINDING_WORKERS';

          t.update(jobRef, {
            refundedAllocations: rAlloc,
            refundedAmount: rAmt,
            paymentStatus: nextRefundTotal >= grossAmt ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
            status: newStatus,
            updatedAt: FieldValue.serverTimestamp(),
          });

          t.set(db.collection('refunds').doc(), {
            jobId,
            paymentId: pId,
            customerId: uid,
            amount: amountToRefund,
            reason: 'Unfulfilled Worker Slot',
            razorpayRefundId: rzpRefundId,
            status: 'PROCESSED',
            processedBy: uid,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });

          t.update(db.collection('refund_operations').doc(assignDocId), {
            status: 'SUCCESS',
            razorpayRefundId: rzpRefundId,
          });

          t.set(db.collection('audit_logs').doc(), {
            action: 'PARTIAL_REFUND_ISSUED',
            adminId: uid,
            actorId: uid,
            targetId: jobId,
            targetType: 'job',
            type: 'partial_refund_issued',
            jobId,
            assignmentId: assignDocId,
            paymentId: pId,
            amount: amountToRefund,
            timestamp: FieldValue.serverTimestamp(),
          });
        });

        await sendPushNotification(
          uid,
          `Refund Initiated: ₹${amountToRefund} 💸`,
          `Razorpay refund (${rzpRefundId}) for your unfulfilled slot is processed. It reflects in 3-5 business days.`,
          { type: 'PAYMENT_RECEIVED', jobId, link: `/jobs/${jobId}` }
        );

        return NextResponse.json({ success: true, refundedAmount: amountToRefund });
      }
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('Mobile API Error:', error);
    const msg = error?.message || 'Internal Server Error';
    const status = msg.startsWith('Unauthorized') ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
