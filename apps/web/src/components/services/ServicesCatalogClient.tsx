'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { serviceCategories } from '@/config/site';
import { fetchActiveCategoriesClient, type WebCategory } from '@/lib/categories-client';
import { useLang } from '@/components/providers/LanguageProvider';

const INITIAL_CATEGORIES: WebCategory[] = serviceCategories.map((c, idx) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  nameHindi: c.nameHindi,
  description: c.description,
  icon: c.icon,
  bgLight: c.bgLight,
  baseRate: c.baseRate,
  rateUnit: 'per hour',
  sortOrder: idx + 1,
}));

export function ServicesCatalogClient() {
  const { lang, t } = useLang();
  const [categories, setCategories] = useState<WebCategory[]>(INITIAL_CATEGORIES);

  useEffect(() => {
    fetchActiveCategoriesClient()
      .then((list) => {
        if (list.length > 0) setCategories(list);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="pt-24 pb-20">
      <div className="bg-gradient-to-br from-blue-50 to-sky-50 py-16 mb-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-block px-4 py-1.5 bg-blue-100 text-blue-700 text-sm font-semibold rounded-full mb-4">
            {t('All Live Services', 'सभी लाइव सेवाएँ')}
          </span>
          <h1 className="font-jakarta text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            {t('Browse Service Categories', 'सभी सेवा श्रेणियाँ')}
          </h1>
          <p className="text-gray-600 text-lg max-w-2xl mx-auto">
            {t(
              'Instantatoz connects you with verified local workers across all active categories. Select any service to see details or book immediately.',
              'Instantatoz आपको सभी सक्रिय श्रेणियों में सत्यापित स्थानीय कामगारों से जोड़ता है। तुरंत बुक करने के लिए श्रेणी चुनें।'
            )}
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((category) => {
            const staticMatch = serviceCategories.find(
              (s) => s.slug === category.slug || s.name.toLowerCase() === category.name.toLowerCase()
            );
            return (
              <div key={category.id} className="group card-premium p-6 hover:border-blue-200 flex flex-col justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div
                    className={`w-14 h-14 rounded-2xl ${category.bgLight || 'bg-blue-50'} flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform`}
                  >
                    <span className="text-3xl">{category.icon}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-jakarta font-bold text-gray-900 mb-0.5">
                        {lang === 'hi' && category.nameHindi ? category.nameHindi : category.name}
                      </h2>
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                        ₹{category.baseRate}/hr
                      </span>
                    </div>
                    {category.nameHindi && lang !== 'hi' && (
                      <p className="text-xs text-blue-600 font-medium mb-1">{category.nameHindi}</p>
                    )}
                    <p className="text-gray-500 text-sm leading-relaxed mb-3">
                      {category.description || 'Verified local workers available by the hour.'}
                    </p>
                    {staticMatch?.subcategories && (
                      <div className="flex flex-wrap gap-1">
                        {staticMatch.subcategories.slice(0, 3).map((sub) => (
                          <span key={sub} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-full">
                            {sub}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <Link
                    href={`/post-job?category=${encodeURIComponent(category.name)}`}
                    className="flex-1 text-center py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-xl transition-colors"
                  >
                    {t('Book Now →', 'अभी बुक करें →')}
                  </Link>
                  <Link
                    href={`/services/${category.slug}`}
                    className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1"
                  >
                    {t('Details', 'विवरण')} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-16 bg-gray-50 rounded-3xl p-8 sm:p-12 text-center">
          <Search className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="font-jakarta font-bold text-xl text-gray-900 mb-2">
            {t("Don't see what you need?", 'आपकी ज़रूरत की श्रेणी ऊपर नहीं दिखी?')}
          </h3>
          <p className="text-gray-500 mb-6">
            {t(
              'Choose "Other Local Work" in our WebApp or check online workers near your GPS location.',
              'आप सीधे "Other Local Work" चुनकर काम पोस्ट कर सकते हैं या 1 km मैप पर कामगार देख सकते हैं।'
            )}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/post-job"
              className="inline-flex items-center justify-center px-6 py-3 bg-blue-700 text-white rounded-xl font-semibold hover:bg-blue-800 transition-colors"
            >
              {t('Post a Job Now', 'जॉब पोस्ट करें')}
            </Link>
            <Link
              href="/find-a-worker"
              className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-white transition-colors"
            >
              {t('Find Workers on 1 km Map', '1 km मैप पर खोजें')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
