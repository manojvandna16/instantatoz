import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Worker Requirements | Instantatoz',
  description:
    'Requirements to join Instantatoz as a worker. Learn about eligibility, documents, category-specific requirements, and the verification process.',
};

export default function WorkerRequirementsPage() {
  return (
    <div className="pt-24 pb-20">
      <div className="bg-gradient-to-br from-emerald-50 to-teal-50 py-16 mb-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block px-4 py-1.5 bg-emerald-100 text-emerald-700 text-sm font-semibold rounded-full mb-4">
            Worker Requirements
          </span>
          <h1 className="font-jakarta text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            What It Takes to Join as a Worker
          </h1>
          <p className="text-gray-600 text-lg max-w-2xl mx-auto">
            Local residents receive first priority. Register with just 1 live Selfie online and bring your documents in person when invited via Call, Email, or WhatsApp.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Local Priority Highlight */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 mb-8 flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
          <div>
            <h2 className="font-jakarta font-bold text-lg text-emerald-950">
              Local Residents Priority &amp; Smartphone Knowledge Required
            </h2>
            <p className="text-sm text-emerald-900 mt-1 leading-relaxed">
              स्थानीय निवासियों को प्रथम वरीयता दी जाएगी (Local residents are given first priority in verification and onboarding). Applicants must also know basic smartphone and app operation (Google Maps navigation, Start/End OTPs, Online/Offline status &amp; notifications).
            </p>
          </div>
        </div>

        {/* Basic eligibility */}
        <div className="card-premium p-8 mb-8">
          <h2 className="font-jakarta font-bold text-2xl text-gray-900 mb-5">Basic Eligibility</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { label: 'Local Priority', req: 'First priority is given to local residents within the active District & Block' },
              { label: 'Smartphone & App Knowledge', req: 'Mandatory ability to use smartphone apps, Google Maps directions, OTPs & Online/Offline toggle' },
              { label: 'Age', req: '18 years or older (subject to applicable law)' },
              { label: 'Nationality/Residence', req: 'Indian resident with valid 10-digit Indian mobile number & Google account' },
              { label: 'Skills', req: 'Genuine skills/experience in at least one active service category' },
              { label: 'Legal Standing', req: 'No legal prohibition on providing the selected service' },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">{item.label}</p>
                  <p className="text-sm text-gray-600">{item.req}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Documents */}
        <div className="card-premium p-8 mb-8">
          <h2 className="font-jakarta font-bold text-2xl text-gray-900 mb-3">Verification Process &amp; Required Documents</h2>
          <p className="text-sm text-gray-600 mb-5">
            Online registration only captures your <span className="font-semibold text-gray-900">1 Live Selfie</span> — no ID documents are uploaded online. After submission, our team will contact you via <span className="font-semibold text-gray-900">Call, Email, or WhatsApp</span> with the date, time &amp; location to bring your original documents for verification.
          </p>
          <div className="space-y-4">
            {[
              { doc: '1. Online at Registration: Live Selfie Only', detail: 'Capture 1 clear face selfie directly during online registration (zero document upload online).', required: true },
              { doc: '2. In-Person Check: Government Photo ID (Original + 1 Photocopy)', detail: 'Bring Masked Aadhaar Card (first 8 digits hidden), PAN Card, Voter ID, or Driving Licence when called for verification.', required: true },
              { doc: '3. In-Person Check: Local Residence Proof', detail: 'Proof of local address for Local Resident Priority onboarding.', required: true },
              { doc: '4. Payout Details: Bank Passbook / UPI ID', detail: 'Valid Bank account + IFSC code or active UPI ID for receiving wallet withdrawals.', required: true },
              { doc: '5. Category-Specific Documents (Bring When Invited)', detail: 'Additional skill, licence, or educational proof depending on your chosen category (listed below).', required: false },
            ].map((item) => (
              <div key={item.doc} className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 mt-1 ${item.required ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                  {item.required ? 'Required' : 'If Applicable'}
                </span>
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{item.doc}</p>
                  <p className="text-gray-600 text-sm">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Category-specific */}
        <div className="card-premium p-8 mb-8">
          <h2 className="font-jakarta font-bold text-2xl text-gray-900 mb-3">Category-Specific Documents (Bring In-Person When Called)</h2>
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 mb-5">
            Note: Medical / Healthcare Assistance services are currently temporarily blocked on the platform.
          </p>
          <div className="space-y-4">
            {[
              {
                cat: '🕉️ Pandit (पंडित जी)',
                req: 'Govt Photo ID + Karmakand / Vedic puja experience proof or local temple/institution reference (if available).',
              },
              {
                cat: '⚡ Skilled Services (Electrician, Plumber, Carpenter, Painter, Mechanic)',
                req: 'Govt Photo ID + ITI / trade certification or prior work experience proof.',
              },
              {
                cat: '🏠 Domestic Work (Maid, Cooking, Babysitting, Home Care)',
                req: 'Govt Photo ID + Local residence proof + Police Verification Certificate (strongly required for home access).',
              },
              {
                cat: '🧹 Cleaning & Maintenance',
                req: 'Govt Photo ID + Local residence proof (Police Verification recommended for commercial/society jobs).',
              },
              {
                cat: '🛵 Delivery & Transport',
                req: 'Govt Photo ID + Valid Indian Driving Licence (Mandatory) + Vehicle RC & Insurance if using own vehicle.',
              },
              {
                cat: '🔨 Labour & Construction',
                req: 'Govt Photo ID (Masked Aadhaar / Voter ID) + e-Shram or Labour Card (if available).',
              },
              {
                cat: '💻 Computer & Office Work',
                req: 'Govt Photo ID + 10th/12th Marksheet & Computer Diploma Certificate (CCC / DCA / ADCA / Tally, if applicable).',
              },
              {
                cat: '📚 Education & Tutoring',
                req: 'Govt Photo ID + Educational qualification certificates / marksheets (12th / Graduation / B.Ed etc.) for subjects taught.',
              },
              {
                cat: '🌱 Agriculture & Gardening / 🏨 Hotel & Event / 🛒 Retail / 🤝 Other Local Work',
                req: 'Govt Photo ID + Local residence proof + relevant work experience or training proof.',
              },
            ].map((item) => (
              <div key={item.cat} className="p-4 bg-gray-50 rounded-xl">
                <p className="font-semibold text-gray-900 text-sm mb-1">{item.cat}</p>
                <p className="text-gray-600 text-xs leading-relaxed">{item.req}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Conduct expectations */}
        <div className="bg-gray-50 rounded-2xl p-8 mb-8">
          <h2 className="font-jakarta font-bold text-2xl text-gray-900 mb-5">Conduct Expectations</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              'Arrive on time to accepted jobs',
              'Perform work professionally and safely',
              'Treat customers with respect at all times',
              'Only enter OTP when physically at the job location',
              'Do not request payment outside the platform',
              'Do not misrepresent your skills or qualifications',
              'Do not accept jobs you are not qualified to perform',
              'Follow all applicable safety standards',
              'Maintain your availability status accurately',
              'Cancel only when genuinely unavoidable',
            ].map((rule) => (
              <div key={rule} className="flex items-start gap-2 text-gray-600 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                {rule}
              </div>
            ))}
          </div>
        </div>

        {/* What leads to suspension */}
        <div className="bg-red-50 border border-red-100 rounded-2xl p-7 mb-10">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-red-800 mb-3">What May Lead to Account Suspension or Termination</h3>
              <ul className="space-y-1 text-red-700 text-sm">
                {[
                  'Providing false information during registration',
                  'Repeated job cancellations or no-shows without valid reason',
                  'Harassment, misconduct, or inappropriate behavior toward customers',
                  'Requesting payment outside the platform',
                  'Fraudulent OTP entry (entering OTP without being at the location)',
                  'Using another person\'s documents or identity',
                  'Violation of platform conduct rules or applicable laws',
                  'Consistently low ratings with substantiated complaints',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="text-center">
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/become-a-worker" className="px-6 py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition-colors">
              Become a Worker
            </Link>
            <Link href="/worker-terms" className="px-6 py-3 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors">
              Read Worker Terms
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
