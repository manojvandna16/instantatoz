import type { Metadata } from 'next';
import Link from 'next/link';
import {
  siteConfig,
  getSupportPhoneHref,
  getWhatsAppHelpHref,
  getFormattedBusinessAddress,
} from '@/config/site';
import { getCmsLegalDoc } from '@/lib/cms-server';
import { CmsLegalBody } from '@/components/cms/CmsLegalBody';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Grievance Redressal | Instantatoz',
  description:
    'File a formal grievance with Instantatoz. Our Grievance Redressal mechanism ensures complaints are addressed within 30 days under Indian law.',
  alternates: {
    canonical: '/grievance-redressal',
  },
};

const LAST_UPDATED = '23 December 2026';

export default async function GrievanceRedressalPage() {
  const cmsDoc = await getCmsLegalDoc('grievance_redressal');
  const officer = siteConfig.grievanceOfficer;
  const fullAddress = officer.address || getFormattedBusinessAddress();

  return (
    <div className="px-6 sm:px-10 py-10 max-w-4xl">
      <div className="mb-8">
        <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Legal</span>
        <h1 className="font-jakarta text-3xl sm:text-4xl font-bold text-gray-900 mt-2 mb-2">
          Grievance Redressal
        </h1>
        <p className="text-gray-500 text-sm">
          Last Updated: {cmsDoc?.lastUpdated || LAST_UPDATED}
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-8 text-sm text-amber-800">
        This Grievance Redressal Policy is provided in accordance with the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and other applicable Indian laws.
      </div>

      {/* Statutory Designated Officer Desk (Always Rendered from centralized siteConfig) */}
      <section className="mb-8">
        <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">
          Designated Grievance Officer
        </h2>
        <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 space-y-2 text-sm text-gray-700">
          <p>
            <span className="font-semibold text-gray-900">Officer Name:</span>{' '}
            {officer.name}
          </p>
          <p>
            <span className="font-semibold text-gray-900">Email:</span>{' '}
            <a href={`mailto:${officer.email}`} className="text-blue-600 hover:underline">
              {officer.email}
            </a>
            {' · '}
            <a href={`mailto:${officer.alternateEmail}`} className="text-blue-600 hover:underline">
              {officer.alternateEmail}
            </a>
          </p>
          <p>
            <span className="font-semibold text-gray-900">Phone / Helpline:</span>{' '}
            <a href={getSupportPhoneHref(officer.phone)} className="text-blue-600 hover:underline">
              {officer.phone}
            </a>
            {' · '}
            <a
              href={getWhatsAppHelpHref('Hello Instantatoz Grievance Desk, I need to report an issue.')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:underline font-medium"
            >
              WhatsApp Support
            </a>
          </p>
          <p>
            <span className="font-semibold text-gray-900">Registered Office / Region:</span>{' '}
            {fullAddress}
          </p>
          <p>
            <span className="font-semibold text-gray-900">MSME Udyam Reg.:</span>{' '}
            {siteConfig.business.udyamNumber}
          </p>
          <p>
            <span className="font-semibold text-gray-900">Available:</span>{' '}
            {siteConfig.contact.workingHours} (excluding public holidays)
          </p>
        </div>
      </section>

      {cmsDoc ? (
        <CmsLegalBody
          content={cmsDoc.content}
          version={cmsDoc.version}
          lastUpdated={cmsDoc.lastUpdated}
        />
      ) : (
        <div className="prose prose-gray max-w-none space-y-8 text-sm leading-relaxed text-gray-700">
          <section>
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">1. Scope</h2>
            <p>
              This policy applies to all users (customers) and workers registered on the Instantatoz platform. If you have a complaint, concern, or grievance regarding the platform&apos;s services, conduct of another user or worker, payment or refund disputes, or data privacy, you may use this mechanism to seek redressal.
            </p>
          </section>

          <section>
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">2. How to File a Grievance</h2>
            <p className="mb-3">To file a formal grievance, please email or message the Grievance Officer with the following information:</p>
            <ol className="list-decimal pl-5 space-y-2">
              <li>Your full name and registered mobile number / email address</li>
              <li>Nature of the grievance (e.g., job dispute, payment issue, worker misconduct, data privacy, content complaint)</li>
              <li>Relevant Job ID, Razorpay Transaction ID, or date and time of the incident</li>
              <li>Description of the issue and supporting evidence (screenshots, documents)</li>
              <li>The resolution you are seeking</li>
            </ol>
            <p className="mt-3">
              Email subject line should read: <span className="font-semibold">&quot;Formal Grievance – [Brief Description]&quot;</span>
            </p>
          </section>

          <section>
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">3. Response Timeline</h2>
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-2">
              <p><span className="font-semibold text-blue-900">Acknowledgement:</span> Within 24 hours (maximum 48 hours) of receiving a valid grievance.</p>
              <p><span className="font-semibold text-blue-900">Resolution:</span> We resolve grievances within <strong>{officer.responseTimeDays} calendar days</strong> of receipt, as required under applicable Indian law.</p>
              <p className="text-xs text-blue-700">Payment gateway or third-party bank verification delays are communicated proactively.</p>
            </div>
          </section>

          <section>
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">4. Types of Grievances Covered</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Job disputes (worker no-show, incomplete work, OTP verification disputes)</li>
              <li>Payment or refund settlement disputes</li>
              <li>Worker misconduct or safety complaints</li>
              <li>Account suspension or verification appeals</li>
              <li>Privacy or data-related complaints</li>
              <li>Platform content or policy complaints</li>
            </ul>
          </section>

          <section>
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-3">5. Escalation</h2>
            <p>
              If you are not satisfied with the resolution provided by the Grievance Officer within 30 days, you may escalate the matter to relevant statutory authorities under applicable Indian law, including:
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>Consumer disputes: National Consumer Helpline or consumer commissions</li>
              <li>Data-related complaints: Data Protection Board / appropriate authority under applicable law</li>
              <li>Other matters: Appropriate courts in Uttarakhand / India</li>
            </ul>
          </section>

          <div className="mt-10 pt-6 border-t border-gray-100 flex flex-wrap gap-3">
            <Link href="/privacy-policy" className="text-blue-600 text-sm hover:underline">Privacy Policy</Link>
            <Link href="/terms-and-conditions" className="text-blue-600 text-sm hover:underline">Terms &amp; Conditions</Link>
            <Link href="/support" className="text-blue-600 text-sm hover:underline">Support Centre</Link>
            <Link href="/contact-us" className="text-blue-600 text-sm hover:underline">Contact Us</Link>
          </div>
        </div>
      )}
    </div>
  );
}
