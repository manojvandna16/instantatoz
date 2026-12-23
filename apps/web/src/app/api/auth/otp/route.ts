import { NextRequest, NextResponse } from 'next/server';
import { adminDb, adminAuth } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

function normalizeIndianPhone(rawPhone: string): { cleanPhone: string; tenDigitNumber: string } | null {
  const digits = rawPhone.replace(/\D/g, '');
  const tenDigitNumber = digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits.length === 10
      ? digits
      : '';

  if (!/^[6-9]\d{9}$/.test(tenDigitNumber)) {
    return null;
  }

  return {
    cleanPhone: `+91${tenDigitNumber}`,
    tenDigitNumber,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, phone, otp } = body;

    if (!phone || typeof phone !== 'string') {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
      return NextResponse.json({ error: 'Please enter a valid 10-digit Indian mobile number' }, { status: 400 });
    }

    const { cleanPhone, tenDigitNumber } = normalized;
    const db = adminDb();
    const otpDocRef = db.collection('otps').doc(cleanPhone);

    if (action === 'send') {
      const fast2smsApiKey = process.env.FAST2SMS_API_KEY;
      if (!fast2smsApiKey) {
        return NextResponse.json(
          { error: 'SMS OTP service is not configured on the server.' },
          { status: 503 }
        );
      }

      // Rate-limit resends per phone number
      const existingDoc = await otpDocRef.get();
      if (existingDoc.exists) {
        const existingData = existingDoc.data();
        const lastSentMs = existingData?.lastSentAt?.toMillis?.() ?? 0;
        const elapsedMs = Date.now() - lastSentMs;
        if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
          return NextResponse.json(
            { error: `Please wait ${waitSec}s before requesting another OTP.` },
            { status: 429 }
          );
        }
      }

      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

      await otpDocRef.set({
        otp: generatedOtp,
        attempts: 0,
        expiresAt,
        lastSentAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
      });

      const smsRoute = process.env.FAST2SMS_ROUTE || 'otp';
      const payload =
        smsRoute === 'q'
          ? {
              route: 'q',
              message: `Your Instantatoz verification OTP is ${generatedOtp}. Valid for 5 minutes.`,
              numbers: tenDigitNumber,
            }
          : {
              route: smsRoute,
              variables_values: generatedOtp,
              numbers: tenDigitNumber,
            };

      const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok || !data.return) {
        console.error('Fast2SMS API Error:', data);
        await otpDocRef.delete().catch(() => {});
        const providerMsg =
          data?.status_code === 996
            ? 'OTP SMS pending Fast2SMS website/KYC verification.'
            : data?.message || 'Failed to send SMS via provider';
        return NextResponse.json({ error: providerMsg }, { status: 502 });
      }

      return NextResponse.json({ success: true, message: 'OTP sent successfully' });
    }

    if (action === 'verify') {
      if (!otp || typeof otp !== 'string') {
        return NextResponse.json({ error: 'OTP is required' }, { status: 400 });
      }

      const trimmedOtp = otp.trim();
      if (!/^\d{6}$/.test(trimmedOtp)) {
        return NextResponse.json({ error: 'Please enter a valid 6-digit OTP' }, { status: 400 });
      }

      // Optional test bypass only outside production when explicitly enabled via server env vars
      const testBypassEnabled =
        process.env.NODE_ENV !== 'production' &&
        process.env.ALLOW_TEST_OTP === 'true' &&
        Boolean(process.env.TEST_OTP_PHONE) &&
        Boolean(process.env.TEST_OTP_CODE) &&
        cleanPhone === process.env.TEST_OTP_PHONE &&
        trimmedOtp === process.env.TEST_OTP_CODE;

      if (!testBypassEnabled) {
        const doc = await otpDocRef.get();
        if (!doc.exists) {
          return NextResponse.json({ error: 'Invalid OTP or expired' }, { status: 400 });
        }

        const data = doc.data();
        const expiresAt = data?.expiresAt?.toDate ? data.expiresAt.toDate() : new Date(0);
        if (expiresAt < new Date()) {
          await otpDocRef.delete();
          return NextResponse.json({ error: 'OTP has expired. Please request a new one.' }, { status: 400 });
        }

        const attempts = Number(data?.attempts || 0);
        if (attempts >= MAX_VERIFY_ATTEMPTS) {
          await otpDocRef.delete();
          return NextResponse.json(
            { error: 'Too many failed attempts. Please request a new OTP.' },
            { status: 429 }
          );
        }

        if (data?.otp !== trimmedOtp) {
          const nextAttempts = attempts + 1;
          if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
            await otpDocRef.delete();
            return NextResponse.json(
              { error: 'Too many failed attempts. Please request a new OTP.' },
              { status: 429 }
            );
          }
          await otpDocRef.update({ attempts: nextAttempts });
          return NextResponse.json({ error: 'Incorrect OTP' }, { status: 400 });
        }

        await otpDocRef.delete();
      }

      let userRecord;
      try {
        userRecord = await adminAuth().getUserByPhoneNumber(cleanPhone);
      } catch (err: unknown) {
        const authErr = err as { code?: string };
        if (authErr.code === 'auth/user-not-found') {
          userRecord = await adminAuth().createUser({ phoneNumber: cleanPhone });
        } else {
          throw err;
        }
      }

      const customToken = await adminAuth().createCustomToken(userRecord.uid);
      return NextResponse.json({ success: true, customToken });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: unknown) {
    console.error('OTP API Error:', error);
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
