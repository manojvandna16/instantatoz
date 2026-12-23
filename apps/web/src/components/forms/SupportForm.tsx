'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { submitSupportTicketAction } from '@/app/actions/support';

const SUPPORT_SUBJECTS = [
  { icon: '💼', title: 'Job Issue' },
  { icon: '💳', title: 'Payment Issue' },
  { icon: '🚩', title: 'Worker Complaint' },
  { icon: '👤', title: 'Account Issue' },
  { icon: '↩️', title: 'Refund Request' },
  { icon: '🛠️', title: 'Technical Issue' },
];

export function SupportForm({ supportEmail }: { supportEmail: string }) {
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    const form = e.currentTarget;
    const fd = new FormData(form);
    const res = await submitSupportTicketAction({
      name: String(fd.get('name') || ''),
      email: String(fd.get('email') || ''),
      phone: String(fd.get('phone') || ''),
      subject: String(fd.get('subject') || ''),
      jobId: String(fd.get('jobid') || ''),
      message: String(fd.get('body') || ''),
    });

    setSubmitting(false);
    if (!res.success) {
      setError(res.error || 'Could not submit your request.');
      return;
    }

    setTicketId(res.ticketId || 'RECEIVED');
    form.reset();
  };

  if (ticketId) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center space-y-3">
        <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto" />
        <h3 className="text-lg font-bold text-green-900">Support Request Submitted</h3>
        <p className="text-sm text-green-800">
          Your ticket reference is <span className="font-mono font-bold">{ticketId}</span>. Our support team will respond within 1–2 business days.
        </p>
        <button
          type="button"
          onClick={() => setTicketId(null)}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="name">
            Your Name <span className="text-red-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            placeholder="Full name"
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="email">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@example.com"
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="phone">
            Registered Phone
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+91 XXXXXXXXXX"
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="category">
            Issue Category <span className="text-red-500">*</span>
          </label>
          <select
            id="category"
            name="subject"
            required
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
          >
            <option value="">Select a category</option>
            {SUPPORT_SUBJECTS.map((c) => (
              <option key={c.title} value={`${c.title} - Instantatoz Support`}>
                {c.icon} {c.title}
              </option>
            ))}
            <option value="Other - Instantatoz Support">🔹 Other</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="jobid">
          Job ID / Transaction ID (if applicable)
        </label>
        <input
          id="jobid"
          name="jobid"
          type="text"
          placeholder="e.g. JOB-20260810-XXXX"
          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
        />
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5" htmlFor="message">
          Describe Your Issue <span className="text-red-500">*</span>
        </label>
        <textarea
          id="message"
          name="body"
          rows={5}
          required
          placeholder="Please describe your issue in detail, including what happened, when it happened, and what you expect as a resolution..."
          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition resize-none"
        />
      </div>

      <div className="flex items-start gap-3">
        <input
          id="consent"
          type="checkbox"
          required
          className="mt-1 w-4 h-4 accent-blue-600 rounded"
        />
        <label htmlFor="consent" className="text-xs text-gray-500 leading-relaxed">
          I confirm that the information provided is accurate. I understand that Instantatoz
          will use this information solely to address my support request as described in the{' '}
          <Link href="/privacy-policy" className="text-blue-600 hover:underline">
            Privacy Policy
          </Link>
          .
        </label>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full sm:w-auto px-8 py-3.5 bg-blue-700 text-white rounded-xl font-semibold text-sm hover:bg-blue-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
        {submitting ? 'Submitting...' : 'Send Support Request'}
      </button>
      <p className="text-xs text-gray-400 mt-2">
        Or email us directly at{' '}
        <a href={`mailto:${supportEmail}`} className="text-blue-600 hover:underline">
          {supportEmail}
        </a>
      </p>
    </form>
  );
}
