import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { adminDb, verifyIdToken } from '@/lib/firebase-admin';
import { serviceCategories, isCategoryDocBlocked, isMedicalCategoryName } from '@/config/site';

async function requireUser(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  try {
    return await verifyIdToken(authHeader.slice('Bearer '.length));
  } catch {
    return null;
  }
}

// Initialized inside handler so env vars are read at runtime on Vercel
function getRazorpay() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
}

async function resolveServerAmountInPaise(
  userId: string,
  body: Record<string, any>
): Promise<{ amountPaise: number; validatedJobId?: string }> {
  const db = adminDb();
  const jobId = String(body.jobId || body.notes?.jobId || '').trim();

  if (jobId) {
    const jobSnap = await db.collection('jobs').doc(jobId).get();
    if (!jobSnap.exists) {
      throw new Error('Booking not found for order creation.');
    }
    const jobData = jobSnap.data()!;
    if (jobData.customerId !== userId) {
      throw new Error('Forbidden: booking belongs to another user.');
    }
    const totalRupees = Number(jobData.totalAmount);
    if (!Number.isFinite(totalRupees) || totalRupees < 1) {
      throw new Error('Invalid booking total amount.');
    }
    return { amountPaise: Math.round(totalRupees * 100), validatedJobId: jobId };
  }

  const category = String(body.category || '').trim();
  if (category) {
    const catLower = category.toLowerCase();
    let hourlyRate = 150;
    const catSnap = await db.collection('categories').get();
    const docsWithName = catSnap.docs
      .map((d) => d.data())
      .filter((d) => String(d.name || '').trim().toLowerCase() === catLower);

    if (docsWithName.length > 0) {
      const catMatch = docsWithName.find((d) => !isCategoryDocBlocked(d));
      if (!catMatch) {
        throw new Error(`Service category "${category}" is temporarily paused or blocked.`);
      }
      if (Number(catMatch.baseRate) > 0) {
        hourlyRate = Number(catMatch.baseRate);
      }
    } else {
      if (isMedicalCategoryName(category)) {
        throw new Error(`Service category "${category}" is temporarily unavailable.`);
      }
      const staticCat = serviceCategories.find(
        (s) => s.name.toLowerCase() === catLower || s.slug.toLowerCase() === catLower
      );
      if (staticCat && staticCat.baseRate > 0) hourlyRate = staticCat.baseRate;
    }
    const hours = Math.min(24, Math.max(1, parseInt(String(body.estimatedHours ?? 1), 10) || 1));
    const workers = Math.min(20, Math.max(1, parseInt(String(body.requiredWorkers ?? 1), 10) || 1));
    return { amountPaise: Math.round(hourlyRate * hours * workers * 100) };
  }

  throw new Error('A valid booking jobId or service category is required to create a payment order.');
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { currency = 'INR', receipt, notes } = body;

    let resolved: { amountPaise: number; validatedJobId?: string };
    try {
      resolved = await resolveServerAmountInPaise(user.uid, body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid order request';
      const status = msg.startsWith('Forbidden') ? 403 : 400;
      return NextResponse.json({ error: msg }, { status });
    }

    if (resolved.amountPaise < 100) {
      return NextResponse.json(
        { error: 'Amount must be at least 100 paise (₹1)' },
        { status: 400 }
      );
    }

    const razorpay = getRazorpay();
    const order = await razorpay.orders.create({
      amount: resolved.amountPaise,
      currency,
      receipt: receipt || `rcpt_${Date.now()}`,
      notes: {
        ...(notes && typeof notes === 'object' ? notes : {}),
        ...(resolved.validatedJobId ? { jobId: resolved.validatedJobId } : {}),
        customerId: user.uid,
      },
    });

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
    });
  } catch (error: unknown) {
    console.error('[Razorpay] Create order error:', error);
    const err = error as { statusCode?: number; message?: string };
    if (err?.statusCode === 401) {
      return NextResponse.json(
        { error: 'Payment gateway authentication failed' },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to create payment order' },
      { status: 500 }
    );
  }
}
