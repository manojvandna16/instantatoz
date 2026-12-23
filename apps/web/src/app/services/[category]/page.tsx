import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { serviceCategories, isCategoryDocBlocked, isMedicalCategoryName } from '@/config/site';
import { adminDb } from '@/lib/firebase-admin';
import { slugifyCategoryName } from '@/lib/categories-client';
import { ArrowLeft, CheckCircle2, ChevronRight, PauseCircle } from 'lucide-react';

type Props = {
  params: Promise<{ category: string }>;
};

export const dynamicParams = true;

export async function generateStaticParams() {
  return serviceCategories.map((cat) => ({ category: cat.slug }));
}

async function resolveCategory(slug: string) {
  const staticCat = serviceCategories.find((c) => c.slug === slug);
  try {
    const snap = await adminDb().collection('categories').get();
    for (const d of snap.docs) {
      const data = d.data();
      if (!data.name) continue;
      const docSlug = slugifyCategoryName(String(data.name));
      if (docSlug === slug || (staticCat && String(data.name).toLowerCase() === staticCat.name.toLowerCase())) {
        const blocked = isCategoryDocBlocked(data);
        return {
          name: String(data.name).trim(),
          nameHindi: data.nameHindi ? String(data.nameHindi).trim() : staticCat?.nameHindi || '',
          slug: staticCat?.slug || docSlug,
          description: data.description ? String(data.description).trim() : staticCat?.description || 'Verified local hourly workers available near you.',
          icon: String(data.icon || staticCat?.icon || '🛠️'),
          bgLight: staticCat?.bgLight || 'bg-blue-50',
          baseRate: typeof data.baseRate === 'number' && data.baseRate > 0 ? data.baseRate : staticCat?.baseRate || 150,
          subcategories: staticCat?.subcategories || [String(data.name).trim()],
          blocked,
          blockReason: data.blockReason ? String(data.blockReason) : '',
        };
      }
    }
  } catch {
    // fallback to static config
  }
  if (isMedicalCategoryName(slug)) {
    return {
      name: 'Healthcare Assistance',
      nameHindi: 'स्वास्थ्य एवं देखभाल सहायता',
      slug: 'healthcare-assistance',
      description: 'Medical & nursing assistance services are currently temporarily paused by policy.',
      icon: '🏥',
      bgLight: 'bg-red-50',
      baseRate: 150,
      subcategories: [],
      blocked: true,
      blockReason: 'Temporarily paused — medical/clinical support is disabled on the platform.',
    };
  }
  return staticCat
    ? {
        name: staticCat.name,
        nameHindi: staticCat.nameHindi || '',
        slug: staticCat.slug,
        description: staticCat.description,
        icon: staticCat.icon,
        bgLight: staticCat.bgLight,
        baseRate: staticCat.baseRate,
        subcategories: [...staticCat.subcategories],
        blocked: false,
        blockReason: '',
      }
    : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const cat = await resolveCategory(slug);
  if (!cat) return { title: 'Service Not Found | Instantatoz' };
  return {
    title: `${cat.name} | Instantatoz Services`,
    description: `Book verified ${cat.name.toLowerCase()} workers on-demand through Instantatoz. ${cat.description}`,
  };
}

export default async function CategoryPage({ params }: Props) {
  const { category: slug } = await params;
  const category = await resolveCategory(slug);

  if (!category) notFound();

  if (category.blocked) {
    return (
      <div className="pt-28 pb-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-xl mx-auto bg-amber-50 border border-amber-200 rounded-3xl p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
            <PauseCircle className="w-8 h-8" />
          </div>
          <h1 className="font-jakarta text-2xl sm:text-3xl font-bold text-gray-900">
            {category.name} — Temporarily Unavailable
          </h1>
          <p className="text-sm text-gray-700 leading-relaxed">
            {category.blockReason ||
              'This service category has been temporarily paused by the administrator. यह सेवा अभी अस्थायी रूप से बंद रखी गई है।'}
          </p>
          <div className="pt-2 flex flex-wrap gap-3 justify-center">
            <Link
              href="/services"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Browse Active Services / अन्य सेवाएँ देखें
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6">
        <nav className="flex items-center gap-2 text-sm text-gray-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4" />
          <Link href="/services" className="hover:text-blue-600 transition-colors">Services</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-gray-900 font-medium">{category.name}</span>
        </nav>
      </div>

      <div className={`${category.bgLight} py-14 mb-14`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <div className={`w-20 h-20 rounded-3xl ${category.bgLight} border-2 border-white shadow-lg flex items-center justify-center flex-shrink-0`}>
              <span className="text-4xl">{category.icon}</span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h1 className="font-jakarta text-3xl sm:text-4xl font-bold text-gray-900">
                  {category.name}
                </h1>
                <span className="px-3 py-1 rounded-full bg-white text-emerald-700 text-sm font-bold border border-emerald-200">
                  ₹{category.baseRate}/hr
                </span>
              </div>
              {category.nameHindi && (
                <p className="text-sm font-semibold text-blue-700 mb-1">{category.nameHindi}</p>
              )}
              <p className="text-gray-600 text-lg max-w-2xl">{category.description}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2">
            <h2 className="font-jakarta font-bold text-xl text-gray-900 mb-5">
              Available Work Types
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 mb-10">
              {category.subcategories.map((sub) => (
                <div
                  key={sub}
                  className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-100 shadow-sm"
                >
                  <CheckCircle2 className="w-5 h-5 text-blue-500 flex-shrink-0" />
                  <span className="text-gray-800 font-medium text-sm">{sub}</span>
                </div>
              ))}
            </div>

            <div className="bg-blue-50 rounded-2xl p-6">
              <h3 className="font-jakarta font-bold text-gray-900 mb-3">
                How to Book a {category.name} Worker
              </h3>
              <ol className="space-y-3">
                {[
                  `Open Booking and select "${category.name}"`,
                  'Pick work details from quick preset tags, select hours (default 1h) & Instant or Scheduled timing',
                  'Confirm your District, Block, Address & automatic GPS pin',
                  'Pay securely via Razorpay (UPI, Card, Wallet, Net Banking) — nearby 1 km workers get priority alert',
                  'Worker accepts and opens Google Maps directions straight to your location',
                  'Share 4-digit Start Work OTP inside your booking screen when the worker arrives',
                  'Server tracks live work timer transparently',
                  'Share 4-digit End Work OTP when finished, then rate the worker',
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-gray-700">
                    <span className="w-5 h-5 rounded-full bg-blue-200 text-blue-800 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="space-y-5">
            <div className="card-premium p-6">
              <h3 className="font-jakarta font-bold text-gray-900 mb-4">Quick Actions</h3>
              <div className="space-y-3">
                <Link
                  href={`/post-job?category=${encodeURIComponent(category.name)}`}
                  className="block w-full text-center px-4 py-3 bg-blue-700 text-white rounded-xl font-semibold hover:bg-blue-800 transition-colors"
                >
                  Book {category.name} Now →
                </Link>
                <Link
                  href="/find-a-worker"
                  className="block w-full text-center px-4 py-3 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
                >
                  Browse 1 km Nearby Map
                </Link>
                <Link
                  href="/pricing"
                  className="block w-full text-center px-4 py-3 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
                >
                  View Pricing
                </Link>
              </div>
            </div>

            <div className="bg-amber-50 rounded-2xl p-5 border border-amber-100">
              <p className="text-amber-800 text-sm font-semibold mb-2">Note on Regulated Professions</p>
              <p className="text-amber-700 text-xs leading-relaxed">
                For categories involving healthcare, electrical, or other regulated professions, workers
                are expected to hold applicable qualifications or licences as required by law.
              </p>
            </div>

            <div className="card-premium p-5">
              <p className="text-gray-900 font-semibold text-sm mb-2">Need Help?</p>
              <p className="text-gray-500 text-xs mb-3">
                Can&apos;t find what you&apos;re looking for? Contact our support team.
              </p>
              <a
                href="mailto:support@instantatoz.online"
                className="text-blue-600 text-xs font-medium hover:underline"
              >
                support@instantatoz.online
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10">
          <Link
            href="/services"
            className="inline-flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Services
          </Link>
        </div>
      </div>
    </div>
  );
}
