import type { Metadata } from 'next';
import { siteConfig, getSupportPhoneHref } from '@/config/site';
import { getCmsLegalDoc } from '@/lib/cms-server';
import { CmsLegalBody } from '@/components/cms/CmsLegalBody';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Payment Policy | Instantatoz',
  description:
    'Understand prepaid booking payments, OTP-protected release, platform commission deduction from worker payout, and refund timelines on Instantatoz.',
  alternates: {
    canonical: '/payment-policy',
  },
};

const LAST_UPDATED = '23 December 2026';

export default async function PaymentPolicyPage() {
  const cmsDoc = await getCmsLegalDoc('payment_policy');

  return (
    <div className="px-6 sm:px-10 py-10 max-w-4xl">
      {/* Header */}
      <div className="mb-8 pb-6 border-b border-gray-100">
        <div className="inline-flex items-center gap-2 bg-orange-50 text-orange-700 text-xs font-semibold px-3 py-1 rounded-full mb-4">
          Legal Document
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Payment Policy</h1>
        <p className="text-sm text-gray-500">Last updated: {cmsDoc?.lastUpdated || LAST_UPDATED}</p>
      </div>

      {/* Security Warning */}
      <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-8">
        <p className="text-sm text-red-800 leading-relaxed font-semibold">
          ⚠️ Security Warning: Never share your OTP, card number, CVV, PIN, UPI PIN, or any payment
          credentials with Workers or any third party. Only share Start Work OTP when the worker
          physically arrives and End Work OTP after your job is completed. Report issues to{' '}
          {siteConfig.supportEmail}.
        </p>
      </div>

      {cmsDoc ? (
        <CmsLegalBody
          content={cmsDoc.content}
          version={cmsDoc.version}
          lastUpdated={cmsDoc.lastUpdated}
        />
      ) : (
        <div className="prose prose-gray max-w-none space-y-8">
          {/* Live Gateway Status */}
          <section>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-sm text-emerald-900 leading-relaxed">
                <span className="font-semibold">Live Prepaid Razorpay Checkout:</span> All bookings on
                Instantatoz use live Razorpay prepaid checkout. Your booking payment is captured
                upfront at confirmation, held safely in platform protection, and credited to the
                Worker&apos;s withdrawable wallet only after End Work OTP verification.
              </p>
            </div>
          </section>

          {/* 1. Supported Methods */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">1. Supported Payment Methods</h2>
            <p className="text-gray-700 leading-relaxed mb-3">
              Instantatoz supports the following payment methods through Razorpay:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { method: 'UPI', detail: 'PhonePe, GPay, Paytm, BHIM, and all UPI-enabled apps' },
                { method: 'Debit / Credit Cards', detail: 'Visa, Mastercard, RuPay — Indian-issued cards' },
                { method: 'Net Banking', detail: 'Major Indian banks via Razorpay' },
                { method: 'Digital Wallets', detail: 'Supported wallets enabled on Razorpay Checkout' },
              ].map(({ method, detail }) => (
                <div key={method} className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                  <p className="font-semibold text-gray-800 text-sm">{method}</p>
                  <p className="text-gray-600 text-xs mt-1">{detail}</p>
                </div>
              ))}
            </div>
            <p className="text-gray-700 text-sm leading-relaxed mt-3">
              Cash-on-site settlements are not supported. All transactions are processed securely via
              the Platform to ensure refund eligibility and OTP protection.
            </p>
          </section>

          {/* 2. Payment Processing */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">2. How Prepaid Payments &amp; Escrow Work</h2>
            <p className="text-gray-700 leading-relaxed mb-3">
              Every Instantatoz booking follows our transparent prepaid flow:
            </p>
            <ol className="space-y-3 text-gray-700 text-sm leading-relaxed list-decimal pl-6">
              <li>
                <span className="font-semibold">Exact Upfront Booking Total:</span> At confirmation,
                the Customer pays exactly{' '}
                <span className="font-mono font-semibold text-gray-900">
                  hourlyRate × estimatedHours × requiredWorkers
                </span>{' '}
                upfront via Razorpay. No extra platform commission is added on top of the
                Customer&apos;s displayed booking total.
              </li>
              <li>
                <span className="font-semibold">Upfront Capture &amp; Platform Protection:</span> Your
                prepaid payment is verified via Razorpay server signature/webhook and held safely by
                Instantatoz while nearby verified Workers are notified.
              </li>
              <li>
                <span className="font-semibold">Work Verification (Start &amp; End OTP):</span> Funds
                remain locked throughout the booking and are unlocked only after the Customer provides
                the 4-digit <span className="font-semibold">End Work OTP</span> upon job completion.
              </li>
              <li>
                <span className="font-semibold">Worker Wallet Settlement &amp; Commission:</span> Once End
                Work OTP is verified, the configured platform commission is deducted from the
                Worker&apos;s gross share, and the net payable amount is credited to the Worker&apos;s
                withdrawable wallet balance for UPI/bank payout.
              </li>
              <li>
                <span className="font-semibold">100% Refund Before Work Start:</span> If no Worker is
                assigned or if the Customer cancels before Start Work OTP is verified, a 100% full
                refund is initiated via Razorpay and typically reflects in the original bank account
                or UPI method within <span className="font-semibold">5–7 business days</span>.
              </li>
            </ol>
          </section>

          {/* 3. Payment Status States */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">3. Payment Status States</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border border-gray-200 px-4 py-2 font-semibold text-gray-700">Status</th>
                    <th className="border border-gray-200 px-4 py-2 font-semibold text-gray-700">Description</th>
                  </tr>
                </thead>
                <tbody className="text-gray-700">
                  <tr>
                    <td className="border border-gray-200 px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">PAYMENT_PENDING</span>
                    </td>
                    <td className="border border-gray-200 px-4 py-2">Razorpay order created; awaiting Customer checkout completion.</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border border-gray-200 px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">PAID / CAPTURED</span>
                    </td>
                    <td className="border border-gray-200 px-4 py-2">Prepaid payment captured upfront and held safely by Instantatoz until Work End OTP completion.</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">REFUND_PENDING / PROCESSING</span>
                    </td>
                    <td className="border border-gray-200 px-4 py-2">Cancellation before Start Work OTP or approved refund queued with Razorpay.</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border border-gray-200 px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">REFUNDED</span>
                    </td>
                    <td className="border border-gray-200 px-4 py-2">Refund processed by Razorpay; credited to original UPI/bank/card within 5–7 business days.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Invoices */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">4. Invoices and Receipts</h2>
            <p className="text-gray-700 leading-relaxed">
              Upon successful payment, booking and payment records are visible in My Bookings inside
              the Platform, showing the Job ID, service category, hours, hourly rate, and total
              amount paid. For billing queries, contact us at {siteConfig.supportEmail}.
            </p>
          </section>

          {/* 5. Commission */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">5. Platform Commission (Deducted from Worker Share)</h2>
            <p className="text-gray-700 leading-relaxed">
              Instantatoz deducts the configured platform commission percentage directly from the
              Worker&apos;s earned gross booking amount upon Work End OTP completion—it is{' '}
              <span className="font-semibold">not added as an extra surcharge</span> on top of the
              Customer&apos;s prepaid total. Workers clearly see their gross amount, commission
              deduction, and net withdrawable earnings inside the Worker Dashboard wallet before and
              after accepting any job.
            </p>
          </section>

          {/* 6. Failed Payments & Refunds */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">6. Refunds, Failed &amp; Duplicate Payments</h2>
            <ul className="space-y-2 text-gray-700 text-sm leading-relaxed list-disc pl-6">
              <li>
                <span className="font-semibold">Pre-Work Cancellations &amp; Unassigned Bookings:</span>{' '}
                Full 100% refund is initiated automatically when cancelled before Start Work OTP or if
                no worker is assigned, and typically settles within 5–7 business days after Razorpay
                initiation.
              </li>
              <li>
                <span className="font-semibold">Failed / Duplicate Payments:</span> If funds are
                debited on a failed order or duplicated, Razorpay reverses the charge automatically
                within 5–7 business days. Report suspected issues to {siteConfig.supportEmail}.
              </li>
            </ul>
          </section>

          {/* 7. Contact */}
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-3">7. Payment Support</h2>
            <div className="mt-3 bg-gray-50 rounded-xl p-4 text-sm text-gray-700 space-y-1">
              <p>
                <span className="font-semibold">Email:</span>{' '}
                <a href={`mailto:${siteConfig.supportEmail}`} className="text-orange-600 hover:underline">
                  {siteConfig.supportEmail}
                </a>
                {' · '}
                <a href={`mailto:${siteConfig.alternateEmail}`} className="text-orange-600 hover:underline">
                  {siteConfig.alternateEmail}
                </a>
              </p>
              <p>
                <span className="font-semibold">Phone:</span>{' '}
                <a href={getSupportPhoneHref()} className="text-orange-600 hover:underline">
                  {siteConfig.contact.phone}
                </a>
              </p>
              <p><span className="font-semibold">Include:</span> Your registered mobile number, Job ID, and Razorpay Payment ID.</p>
              <p><span className="font-semibold">Response Time:</span> Within 24–48 business hours</p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
