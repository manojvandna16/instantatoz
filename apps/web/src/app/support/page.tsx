import type { Metadata } from 'next';
import Link from 'next/link';
import { siteConfig, getSupportPhoneHref, getWhatsAppHelpHref } from '@/config/site';
import { SupportForm } from '@/components/forms/SupportForm';

export const metadata: Metadata = {
  title: 'Support Centre | Instantatoz',
  description:
    'Get help with your Instantatoz jobs, payments, account, or refunds. Contact our support team at support@instantatoz.online. Response within 1-2 business days.',
  openGraph: {
    title: 'Support Centre | Instantatoz',
    description:
      'Contact Instantatoz support for job issues, payment disputes, worker complaints, and more.',
    url: `${siteConfig.url}/support`,
  },
};

const categories = [
  {
    icon: '💼',
    title: 'Job Issue',
    desc: 'Worker did not show up, work incomplete, wrong category assigned, job not started, or timer issue.',
    color: 'bg-blue-50 border-blue-200 text-blue-700',
    subject: 'Job Issue - Instantatoz Support',
  },
  {
    icon: '💳',
    title: 'Payment Issue',
    desc: 'Payment deducted but booking not confirmed, double charge, payment gateway error, or transaction failure.',
    color: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    subject: 'Payment Issue - Instantatoz Support',
  },
  {
    icon: '🚩',
    title: 'Worker Complaint',
    desc: 'Report worker misconduct, inappropriate behaviour, fraud, or safety concerns.',
    color: 'bg-red-50 border-red-200 text-red-700',
    subject: 'Worker Complaint - Instantatoz Support',
  },
  {
    icon: '👤',
    title: 'Account Issue',
    desc: 'Unable to log in, account suspended, profile update, or phone number change requests.',
    color: 'bg-violet-50 border-violet-200 text-violet-700',
    subject: 'Account Issue - Instantatoz Support',
  },
  {
    icon: '↩️',
    title: 'Refund Request',
    desc: 'Request a refund for a cancelled booking, unaccepted job, or payment error.',
    color: 'bg-amber-50 border-amber-200 text-amber-700',
    subject: 'Refund Request - Instantatoz Support',
  },
  {
    icon: '🛠️',
    title: 'Technical Issue',
    desc: 'App crash, OTP not received, notification not working, or any technical bug on the platform.',
    color: 'bg-slate-50 border-slate-200 text-slate-700',
    subject: 'Technical Issue - Instantatoz Support',
  },
];

const helpLinks = [
  { href: '/faq', icon: '❓', label: 'Browse the FAQ', desc: '20+ answered questions' },
  { href: '/grievance-redressal', icon: '⚖️', label: 'Grievance Redressal', desc: 'Formal grievance process' },
  { href: '/privacy-policy', icon: '🔒', label: 'Privacy Policy', desc: 'How we use your data' },
  { href: '/refund-policy', icon: '↩️', label: 'Refund Policy', desc: 'Refund rules & timelines' },
  { href: '/cancellation-policy', icon: '❌', label: 'Cancellation Policy', desc: 'When & how to cancel' },
  { href: '/worker-requirements', icon: '📋', label: 'Worker Requirements', desc: 'Documents & eligibility' },
];

export default function SupportPage() {
  return (
    <div className="pt-24 pb-20">
      {/* Hero */}
      <div className="hero-bg py-16 mb-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block px-4 py-1.5 bg-blue-100 text-blue-700 text-sm font-semibold rounded-full mb-4">
            Help & Support
          </span>
          <h1 className="font-jakarta text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            Support Centre
          </h1>
          <p className="text-gray-600 text-lg max-w-2xl mx-auto">
            We are here to help. Choose a support category below, call/WhatsApp us at{' '}
            <a href={getSupportPhoneHref()} className="text-blue-600 font-medium hover:underline">
              {siteConfig.contact.phone}
            </a>
            , or write to{' '}
            <a
              href={`mailto:${siteConfig.supportEmail}`}
              className="text-blue-600 font-medium hover:underline"
            >
              {siteConfig.supportEmail}
            </a>{' '}
            /{' '}
            <a
              href={`mailto:${siteConfig.alternateEmail}`}
              className="text-blue-600 font-medium hover:underline"
            >
              {siteConfig.alternateEmail}
            </a>
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={getSupportPhoneHref()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Call {siteConfig.contact.phone}
            </a>
            <a
              href={getWhatsAppHelpHref('Hello Instantatoz Support, I need help.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              WhatsApp Help
            </a>
          </div>
          <p className="mt-3 text-sm text-gray-500">
            Working hours: {siteConfig.contact.workingHours} &bull; Response time: 1–2 business days
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Support Categories */}
        <div className="mb-16">
          <h2 className="font-jakarta text-2xl font-bold text-gray-900 mb-2 text-center">
            What do you need help with?
          </h2>
          <p className="text-gray-500 text-sm text-center mb-8">
            Click a category to send a pre-formatted email to our support team.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {categories.map((cat) => (
              <a
                key={cat.title}
                href={`mailto:${siteConfig.supportEmail}?subject=${encodeURIComponent(cat.subject)}&body=${encodeURIComponent(`Hello Instantatoz Support,\n\nI need help with: ${cat.title}\n\n[Please describe your issue here]\n\nJob ID (if applicable):\nDate/Time:\nRegistered Phone/Email:\n\nThank you`)}`}
                className={`block rounded-2xl border p-6 transition-all hover:shadow-md hover:-translate-y-0.5 group ${cat.color.replace('text-', 'hover:border-')}`}
                style={{ background: 'white' }}
              >
                <div className={`inline-flex items-center justify-center w-12 h-12 rounded-xl text-2xl mb-4 ${cat.color.split(' ')[0]}`}>
                  {cat.icon}
                </div>
                <h3 className="font-jakarta font-bold text-gray-900 mb-2">{cat.title}</h3>
                <p className="text-gray-500 text-xs leading-relaxed">{cat.desc}</p>
                <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-blue-600 group-hover:gap-2 transition-all">
                  <span>Send Email</span>
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Contact form */}
        <div className="mb-16">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-8 md:p-10">
            <div className="flex items-start gap-4 mb-8">
              <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0">
                ✉️
              </div>
              <div>
                <h2 className="font-jakarta text-2xl font-bold text-gray-900">Send a Message</h2>
                <p className="text-gray-500 text-sm mt-1">
                  Fill in the form and we will respond within 1–2 business days.
                </p>
              </div>
            </div>

            <SupportForm supportEmail={siteConfig.supportEmail} />
          </div>
        </div>

        {/* Helpful resources */}
        <div className="mb-16">
          <h2 className="font-jakarta text-2xl font-bold text-gray-900 mb-6 text-center">
            Helpful Resources
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {helpLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all group"
              >
                <span className="text-2xl">{link.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-jakarta font-semibold text-sm text-gray-900 group-hover:text-blue-700 truncate">
                    {link.label}
                  </p>
                  <p className="text-xs text-gray-500">{link.desc}</p>
                </div>
                <svg className="w-4 h-4 text-gray-400 group-hover:text-blue-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ))}
          </div>
        </div>

        {/* SLA note */}
        <div className="bg-gray-50 rounded-2xl p-6 text-sm text-gray-600 text-center border border-gray-200">
          <p>
            <strong className="text-gray-800">Response Time:</strong> We aim to respond to all support
            requests within <strong className="text-gray-800">1–2 business days</strong> (Monday–Saturday,
            excluding public holidays). Complex disputes may take longer. For urgent safety issues, email us
            with the subject line <strong className="text-gray-800">&ldquo;URGENT&rdquo;</strong> for priority handling.
          </p>
        </div>
      </div>
    </div>
  );
}
