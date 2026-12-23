import type { Metadata } from 'next';
import { siteConfig } from '@/config/site';

export const metadata: Metadata = {
  title: 'Worker Verification Policy | Instantatoz',
  description:
    'Learn how Instantatoz verifies workers, the documents required, verification statuses, and the review process.',
};

const LAST_UPDATED = '17 December 2026';

const statuses = [
  {
    status: 'PENDING',
    color: 'bg-gray-100 text-gray-700',
    description:
      'The Worker has submitted the online registration form and live Selfie. Our team will invite them via Call, Email, or WhatsApp with the time and location for in-person document verification.',
  },
  {
    status: 'UNDER_REVIEW',
    color: 'bg-blue-100 text-blue-700',
    description:
      'The Worker\'s live selfie and in-person presented documents are being reviewed by the Instantatoz team.',
  },
  {
    status: 'VERIFIED',
    color: 'bg-green-100 text-green-700',
    description:
      'The Worker has passed document review and is eligible to accept Jobs on the Platform.',
  },
  {
    status: 'REJECTED',
    color: 'bg-red-100 text-red-700',
    description:
      'The verification was unsuccessful due to incomplete, inaccurate, or unacceptable documentation. The Worker may reapply after addressing the stated reasons.',
  },
  {
    status: 'SUSPENDED',
    color: 'bg-orange-100 text-orange-700',
    description:
      'The Worker\'s account has been temporarily suspended due to policy violations or pending investigation. Job acceptance is restricted during this period.',
  },
  {
    status: 'BLOCKED',
    color: 'bg-rose-100 text-rose-700',
    description:
      'The Worker\'s account has been permanently blocked due to serious violations, criminal conduct, or repeated policy breaches. This action is generally irreversible.',
  },
];

export default function WorkerVerificationPolicyPage() {
  return (
    <div className="px-6 sm:px-10 py-10 max-w-4xl">
      {/* Header */}
      <div className="mb-8 pb-6 border-b border-gray-100">
        <div className="inline-flex items-center gap-2 bg-orange-50 text-orange-700 text-xs font-semibold px-3 py-1 rounded-full mb-4">
          Legal Document
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Worker Verification Policy</h1>
        <p className="text-sm text-gray-500">Last updated: {LAST_UPDATED}</p>
      </div>

      {/* Legal counsel notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
        <p className="text-sm text-amber-800 leading-relaxed">
          <span className="font-semibold">Legal Notice:</span> This policy should be reviewed with
          qualified legal counsel. Verification requirements may vary by service category, region,
          or regulatory updates.
        </p>
      </div>

      {/* Police verification notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-8">
        <p className="text-sm text-blue-800 leading-relaxed">
          <span className="font-semibold">Important Disclaimer:</span> Verification requirements
          vary by service category. Instantatoz does not claim universal police verification for
          all Workers. The verification process involves document-based identity checks and does
          not constitute a criminal background clearance. Users are advised to exercise due
          diligence when allowing Workers access to their homes or sensitive premises.
        </p>
      </div>

      <div className="prose prose-gray max-w-none space-y-8">

        <section>
          <p className="text-gray-700 leading-relaxed">
            Instantatoz is committed to building trust and safety on its Platform by ensuring that
            all Workers who are eligible to accept Jobs have undergone a structured verification
            process. This policy describes the registration requirements, document submission
            process, verification criteria, and Worker status classifications.
          </p>
        </section>

        {/* 1. Registration */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">1. Worker Registration &amp; Eligibility</h2>
          <p className="text-gray-700 leading-relaxed mb-3">
            Local residents within active service Districts/Blocks receive first priority during onboarding and verification. To apply as a Worker, an applicant must:
          </p>
          <ul className="space-y-2 text-gray-700 text-sm leading-relaxed list-disc pl-6">
            <li>Be a local resident (given first priority) aged 18 years or above with an active 10-digit Indian mobile number (with Call and WhatsApp reachability) and Google Sign-In.</li>
            <li>Possess basic working knowledge of operating a smartphone and the Instantatoz app (Google Maps directions, Start/End OTPs, Online/Offline toggle, and notifications).</li>
            <li>Complete the online form with full legal name, service location (District/Block/Village), work categories, and capture <span className="font-semibold">only 1 clear live Selfie photograph</span> — no document files are uploaded online during registration.</li>
            <li>Note: Medical / Healthcare Assistance services are currently temporarily blocked on the Platform.</li>
            <li>Provide valid bank account or UPI details on the Worker Dashboard for payouts, and accept the Worker Terms and Conditions.</li>
          </ul>
        </section>

        {/* 2. Document Submission */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">2. Selfie Capture &amp; In-Person Document Verification</h2>
          <p className="text-gray-700 leading-relaxed mb-3">
            Instantatoz does <span className="font-semibold">not</span> require uploading identity documents or Aadhaar files in the online form. Only your live Selfie photograph is stored securely (via encrypted cloud storage in Supabase/Firebase). After submission, our team invites applicants via <span className="font-semibold">Call, Email, or WhatsApp</span> with the exact Date, Time, and Location for physical document inspection. Applicants must bring the following original documents (plus 1 photocopy):
          </p>

          <h3 className="text-base font-semibold text-gray-800 mb-2">Mandatory Documents (All Categories — Bring In Person)</h3>
          <ul className="space-y-1 text-gray-700 text-sm leading-relaxed list-disc pl-6 mb-4">
            <li>Government-issued photo identity proof: Masked Aadhaar card (first 8 digits hidden), PAN card, Voter ID, or Driving Licence</li>
            <li>Local residence proof (for Local Resident First Priority verification)</li>
            <li>Bank passbook / cancelled cheque or active UPI ID details + 1 recent passport-size photograph</li>
          </ul>

          <h3 className="text-base font-semibold text-gray-800 mb-2">Category-Specific Documents (Bring In Person When Called)</h3>
          <ul className="space-y-1 text-gray-700 text-sm leading-relaxed list-disc pl-6 mb-4">
            <li><span className="font-semibold">Pandit:</span> Govt Photo ID + Karmakand/Vedic puja experience proof or local temple reference (if available)</li>
            <li><span className="font-semibold">Skilled Services</span> (electrician, plumber, carpenter, AC mechanic, etc.): Govt Photo ID + ITI / trade skill certificate or prior experience proof</li>
            <li><span className="font-semibold">Domestic Work &amp; Cleaning/Maintenance:</span> Govt Photo ID + local residence proof + Police Verification Certificate (strongly required for home access)</li>
            <li><span className="font-semibold">Delivery &amp; Transport:</span> Govt Photo ID + valid Indian Driving Licence (mandatory) + Vehicle RC/Insurance (if using own vehicle)</li>
            <li><span className="font-semibold">Labour &amp; Construction:</span> Govt Photo ID + e-Shram / Labour card (if available)</li>
            <li><span className="font-semibold">Computer &amp; Office Work:</span> Govt Photo ID + 10th/12th marksheet &amp; computer diploma (CCC / DCA / ADCA / Tally, if applicable)</li>
            <li><span className="font-semibold">Education &amp; Tutoring:</span> Govt Photo ID + educational qualification certificates / marksheets</li>
            <li><span className="font-semibold">Agriculture, Hotel/Event, Retail &amp; Other Local Work:</span> Govt Photo ID + local residence proof + relevant work experience</li>
            <li><span className="font-semibold">Healthcare Assistance:</span> Currently temporarily blocked by Platform policy until regulated medical credential verification is enabled.</li>
          </ul>

          <p className="text-gray-700 text-sm leading-relaxed">
            Additional proofs may be requested during in-person verification on a case-by-case basis. Profile selfie photographs are stored securely and personal documents are not shared with Users or third parties except as required by law.
          </p>
        </section>

        {/* 3. Review Process */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">3. Verification Review Process</h2>
          <p className="text-gray-700 leading-relaxed mb-3">
            Upon submitting the online form and live Selfie, verification proceeds as follows:
          </p>
          <ol className="space-y-3 text-gray-700 text-sm leading-relaxed list-decimal pl-6">
            <li>
              <span className="font-semibold">Application Receipt:</span> The Worker&apos;s application
              status is set to &quot;PENDING&quot; and a confirmation notice advises waiting for a verification invite.
            </li>
            <li>
              <span className="font-semibold">Call / Email / WhatsApp Invitation:</span> Our team contacts
              the Worker via Call, Email, or WhatsApp specifying the Date, Time, and Location for verification.
              Local residents receive priority scheduling.
            </li>
            <li>
              <span className="font-semibold">In-Person Document Check &amp; App Briefing:</span> The team inspects
              original ID and category-specific documents matching the online Selfie and confirms basic smartphone &amp; app knowledge.
            </li>
            <li>
              <span className="font-semibold">Verification Decision:</span> Upon successful inspection, the
              Worker is marked &quot;VERIFIED / ACTIVE&quot; and can go Online to accept jobs. If documents are
              insufficient or mismatched, the Worker is informed with the reason.
            </li>
            <li>
              <span className="font-semibold">Ongoing Compliance:</span> Verified Workers are
              expected to maintain accurate profile information. The Company reserves the right to
              re-verify Workers at any time.
            </li>
          </ol>
          <p className="text-gray-700 text-sm leading-relaxed mt-3">
            The target review timeline is <span className="font-semibold">2–3 working days</span>{' '}
            from submission, subject to volume and scheduling availability.
          </p>
        </section>

        {/* 4. Activation Criteria */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">4. Verification Activation Criteria</h2>
          <p className="text-gray-700 leading-relaxed mb-3">
            A Worker will be activated (status: VERIFIED / ACTIVE) only when all of the following
            conditions are met:
          </p>
          <ul className="space-y-2 text-gray-700 text-sm leading-relaxed list-disc pl-6">
            <li>The online live Selfie clearly matches the applicant appearing for in-person inspection.</li>
            <li>All mandatory and category-specific original documents have been verified in person.</li>
            <li>The applicant demonstrates basic smartphone and app knowledge (Maps, OTP, Online/Offline status).</li>
            <li>The Worker has accepted the Worker Terms and Conditions.</li>
            <li>No red flags or adverse information has been identified during the review.</li>
          </ul>
        </section>

        {/* 5. Status Definitions */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">5. Worker Account Statuses</h2>
          <div className="space-y-3">
            {statuses.map(({ status, color, description }) => (
              <div key={status} className="flex gap-4 items-start border border-gray-100 rounded-xl p-4">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold shrink-0 ${color}`}>
                  {status}
                </span>
                <p className="text-gray-700 text-sm leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Re-verification */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">6. Re-verification and Document Updates</h2>
          <p className="text-gray-700 leading-relaxed">
            Workers must update their documents when their identity document expires, when they
            add a new skill category that requires additional documentation, or when requested by
            the Company. Failure to provide updated documents may result in the Worker&apos;s status
            being changed to PENDING or SUSPENDED until re-verification is complete.
          </p>
        </section>

        {/* 7. Appeal */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">7. Rejection Appeal Process</h2>
          <p className="text-gray-700 leading-relaxed">
            Workers whose verification is rejected may appeal the decision by writing to{' '}
            {siteConfig.supportEmail} with the subject line &quot;Verification Appeal — [Registered
            Mobile Number]&quot;. Appeals should include the original rejection reason, corrected or
            clarifying information. Appeals will be reviewed within 3–5 working days.
          </p>
        </section>

        {/* 8. Contact */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-3">8. Contact for Verification Queries</h2>
          <div className="bg-gray-50 rounded-xl p-4 text-sm text-gray-700 space-y-1">
            <p>
              <span className="font-semibold">Email:</span>{' '}
              <a href={`mailto:${siteConfig.supportEmail}`} className="text-orange-600 hover:underline">
                {siteConfig.supportEmail}
              </a>
            </p>
            <p><span className="font-semibold">Subject:</span> &quot;Worker Verification — [Mobile Number]&quot;</p>
            <p><span className="font-semibold">Response Time:</span> Within 48–72 business hours</p>
          </div>
        </section>

      </div>
    </div>
  );
}
