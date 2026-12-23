import type { Metadata } from 'next';
import Link from 'next/link';
import {
  siteConfig,
  getSupportPhoneHref,
  getWhatsAppHelpHref,
  getFormattedBusinessAddress,
} from '@/config/site';
import { Mail, Clock, Globe, MessageSquare, Phone, MapPin, MessageCircle, Building2 } from 'lucide-react';
import { ContactForm } from './ContactForm';

export const metadata: Metadata = {
  title: 'Contact Us | Instantatoz',
  description:
    'Get in touch with the Instantatoz team. Support for customers and workers in Uttarkashi & across Uttarakhand.',
  alternates: {
    canonical: '/contact-us',
  },
};

export default function ContactPage() {
  const fullAddress = getFormattedBusinessAddress();
  const phoneHref = getSupportPhoneHref();
  const whatsappHref = getWhatsAppHelpHref('Hello Instantatoz Support, I need assistance.');

  return (
    <div className="pt-24 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-14">
          <span className="inline-block px-4 py-1.5 bg-blue-50 text-blue-700 text-sm font-semibold rounded-full mb-4">
            Contact Us
          </span>
          <h1 className="font-jakarta text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            We&apos;re Here to Help
          </h1>
          <p className="text-gray-600 text-lg max-w-xl mx-auto">
            Have a question, concern, or feedback? Reach out to the Instantatoz support team.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12">
          {/* Contact info */}
          <div className="space-y-5">
            <div className="card-premium p-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 bg-blue-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Phone className="w-5 h-5 text-blue-600" />
                </div>
                <div className="space-y-2 flex-1">
                  <h3 className="font-jakarta font-bold text-gray-900">Phone &amp; WhatsApp Helpdesk</h3>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={phoneHref}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call {siteConfig.contact.phone}
                    </a>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp Support
                    </a>
                  </div>
                  <p className="text-gray-500 text-xs">{siteConfig.contact.workingHours} (IST)</p>
                </div>
              </div>
            </div>

            <div className="card-premium p-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 bg-blue-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-jakarta font-bold text-gray-900 mb-1">Support Emails</h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <a
                      href={`mailto:${siteConfig.supportEmail}`}
                      className="text-blue-600 hover:underline font-medium"
                    >
                      {siteConfig.supportEmail}
                    </a>
                    <span className="text-gray-400">·</span>
                    <a
                      href={`mailto:${siteConfig.alternateEmail}`}
                      className="text-blue-600 hover:underline font-medium"
                    >
                      {siteConfig.alternateEmail}
                    </a>
                  </div>
                  <p className="text-gray-500 text-xs mt-1">
                    We respond within 1–2 business days.
                  </p>
                </div>
              </div>
            </div>

            <div className="card-premium p-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 bg-blue-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-jakarta font-bold text-gray-900 mb-1">Operating Office</h3>
                  <p className="text-gray-700 text-sm font-medium">{fullAddress}</p>
                  <p className="text-gray-500 text-xs mt-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {siteConfig.contact.workingHours}
                  </p>
                </div>
              </div>
            </div>

            <div className="card-premium p-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 bg-blue-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Globe className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-jakarta font-bold text-gray-900 mb-1">Official Website &amp; WebApp</h3>
                  <a
                    href={siteConfig.url}
                    className="text-blue-600 hover:underline font-medium"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {siteConfig.domain}
                  </a>
                </div>
              </div>
            </div>

            {/* Centralized Business & Compliance Details */}
            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 text-sm text-gray-700 space-y-1.5">
              <p className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                Business &amp; MSME Details
              </p>
              <p><span className="font-medium text-gray-900">Brand:</span> {siteConfig.name} ({siteConfig.business.legalEntityName})</p>
              <p><span className="font-medium text-gray-900">MSME / Udyam Reg.:</span> {siteConfig.business.udyamNumber}</p>
              <p><span className="font-medium text-gray-900">Entity Status:</span> {siteConfig.business.cin}</p>
              <p><span className="font-medium text-gray-900">GSTIN:</span> {siteConfig.business.gstin}</p>
              <p><span className="font-medium text-gray-900">Region:</span> {siteConfig.contact.city}, {siteConfig.contact.state} ({siteConfig.contact.pincode})</p>
              <p><span className="font-medium text-gray-900">Grievance Officer:</span> {siteConfig.grievanceOfficer.name} ({siteConfig.grievanceOfficer.email} / {siteConfig.grievanceOfficer.alternateEmail})</p>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-gray-900">Quick Links</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'FAQ', href: '/faq' },
                  { label: 'Support Center', href: '/support' },
                  { label: 'Grievance Redressal', href: '/grievance-redressal' },
                  { label: 'Privacy Policy', href: '/privacy-policy' },
                ].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-blue-50 hover:text-blue-700 transition-colors"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Contact form */}
          <div className="card-premium p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-blue-600" />
              </div>
              <h2 className="font-jakarta font-bold text-gray-900 text-lg">Send a Message</h2>
            </div>
            <ContactForm />
          </div>
        </div>
      </div>
    </div>
  );
}
