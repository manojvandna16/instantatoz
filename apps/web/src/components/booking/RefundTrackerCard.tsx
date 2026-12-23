'use client';

import { CheckCircle2, Clock, RefreshCw, AlertTriangle, IndianRupee } from 'lucide-react';
import { useLang } from '@/components/providers/LanguageProvider';

export interface RefundStatusInfo {
  status?: string;
  razorpayStatus?: string | null;
  refundAmount?: number;
  razorpayRefundId?: string | null;
  initiatedAt?: string | null;
  processedAt?: string | null;
  failureReason?: string | null;
}

interface RefundTrackerCardProps {
  jobStatus: string;
  paymentStatus?: string;
  totalAmount?: number;
  refundInfo?: RefundStatusInfo | null;
}

export function RefundTrackerCard({
  jobStatus,
  paymentStatus,
  totalAmount = 0,
  refundInfo,
}: RefundTrackerCardProps) {
  const { t } = useLang();

  const paySt = String(paymentStatus || '').toUpperCase();
  const rStatus = String(refundInfo?.status || '').toUpperCase();
  const rzpSt = String(refundInfo?.razorpayStatus || '').toLowerCase();

  const isFailed = rStatus === 'FAILED';
  const isRefunded =
    rStatus === 'PROCESSED' ||
    rzpSt === 'processed' ||
    jobStatus === 'REFUNDED' ||
    paySt === 'REFUNDED' ||
    paySt === 'PARTIALLY_REFUNDED';
  const isProcessing =
    isRefunded ||
    rStatus === 'PROCESSING' ||
    Boolean(refundInfo?.razorpayRefundId);
  const isInitiated =
    isProcessing ||
    rStatus === 'PENDING' ||
    paySt === 'REFUND_PENDING' ||
    Boolean(refundInfo);

  if (!isInitiated && !['CANCELLED', 'REFUNDED'].includes(jobStatus)) {
    return null;
  }

  // Do not show refund tracker on unpaid PAYMENT_PENDING cancellations
  if (!isInitiated && paySt === 'PENDING') {
    return null;
  }

  const amountDisplay = Number(refundInfo?.refundAmount || totalAmount || 0);
  const steps = [
    {
      key: 'initiated',
      label: t('Initiated', 'शुरू हुआ'),
      done: isInitiated,
      active: isInitiated && !isProcessing && !isFailed,
    },
    {
      key: 'processing',
      label: t('Processing', 'प्रक्रिया में'),
      done: isProcessing,
      active: isProcessing && !isRefunded && !isFailed,
    },
    {
      key: 'refunded',
      label: t('Refunded', 'खाते में वापस'),
      done: isRefunded,
      active: false,
    },
  ];

  return (
    <div
      className={`rounded-2xl border p-5 space-y-4 ${
        isFailed
          ? 'bg-red-50 border-red-200'
          : isRefunded
          ? 'bg-emerald-50 border-emerald-200'
          : 'bg-blue-50 border-blue-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
            {t('Refund Status Tracker', 'रिफंड स्टेटस ट्रैकर')}
          </p>
          <p className="text-sm font-bold text-gray-900 mt-0.5 flex items-center gap-1">
            {amountDisplay > 0 && (
              <span className="inline-flex items-center">
                <IndianRupee className="w-3.5 h-3.5" />
                {amountDisplay}
              </span>
            )}
            <span>
              {isFailed
                ? t('Refund Failed — Contact Support', 'रिफंड विफल — सहायता से संपर्क करें')
                : isRefunded
                ? t('Refund Processed via Razorpay', 'Razorpay द्वारा रिफंड पूरा हो गया')
                : isProcessing
                ? t('Processing with Bank / UPI', 'बैंक / UPI के साथ प्रक्रिया में')
                : t('Refund Queued', 'रिफंड कतार में है')}
            </span>
          </p>
        </div>
        {refundInfo?.razorpayRefundId && (
          <span className="text-[11px] font-mono bg-white px-2.5 py-1 rounded-lg border border-gray-200 text-gray-700">
            {refundInfo.razorpayRefundId}
          </span>
        )}
      </div>

      {/* 3-Step Visual Stepper */}
      <div className="grid grid-cols-3 gap-2 relative">
        {steps.map((step, idx) => (
          <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                isFailed && idx > 0
                  ? 'bg-red-100 border-red-400 text-red-700'
                  : step.done
                  ? 'bg-[#10B981] border-[#10B981] text-white'
                  : step.active
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-gray-300 text-gray-400'
              }`}
            >
              {isFailed && idx > 0 ? (
                <AlertTriangle className="w-4 h-4" />
              ) : step.done ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : step.active ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Clock className="w-4 h-4" />
              )}
            </div>
            <p
              className={`text-xs font-bold ${
                step.done || step.active ? 'text-gray-900' : 'text-gray-500'
              }`}
            >
              {idx + 1}. {step.label}
            </p>
          </div>
        ))}
      </div>

      {isFailed && refundInfo?.failureReason && (
        <p className="text-xs text-red-700 bg-white/80 rounded-xl px-3 py-2 border border-red-200">
          {refundInfo.failureReason}
        </p>
      )}

      <p className="text-[11px] text-gray-600">
        {t(
          'Bank / UPI credits typically appear within 5–7 business days after Razorpay initiation.',
          'Razorpay से रिफंड शुरू होने के बाद बैंक या UPI खाते में राशि आने में सामान्यतः 5–7 कार्यदिवस लगते हैं।'
        )}
      </p>
    </div>
  );
}
