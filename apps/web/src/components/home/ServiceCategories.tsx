'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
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

export function ServiceCategories() {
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
    <section className="section-padding bg-white" id="services">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-14"
        >
          <span className="inline-block px-4 py-1.5 bg-blue-50 text-blue-700 text-sm font-semibold rounded-full mb-4">
            {t('What We Offer', 'हमारी सेवाएँ')}
          </span>
          <h2 className="font-jakarta text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
            {t('Browse Service Categories', 'सभी सेवा श्रेणियाँ देखें')}
          </h2>
          <p className="text-gray-500 text-lg max-w-2xl mx-auto">
            {t(
              'Same live categories and hourly rates available inside the Instantatoz App — pick a service and book right away.',
              'ऐप के अंदर मिलने वाली सभी लाइव सेवाएँ और घंटे के रेट — अपनी ज़रूरत के अनुसार तुरंत बुक करें।'
            )}
          </p>
        </motion.div>

        {/* Live Synced Category Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {categories.map((category, index) => (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.03 }}
            >
              <Link
                href={`/services/${category.slug}`}
                className="group block card-premium p-5 hover:border-blue-200 h-full"
              >
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div
                    className={`w-12 h-12 rounded-2xl ${category.bgLight || 'bg-blue-50'} flex items-center justify-center group-hover:scale-110 transition-transform duration-200`}
                  >
                    <span className="text-2xl">{category.icon}</span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    ₹{category.baseRate}/hr
                  </span>
                </div>
                <h3 className="font-jakarta font-semibold text-gray-900 text-sm leading-tight mb-1">
                  {lang === 'hi' && category.nameHindi ? category.nameHindi : category.name}
                </h3>
                {category.nameHindi && lang !== 'hi' && (
                  <p className="text-[11px] text-blue-600 font-medium mb-1 truncate">{category.nameHindi}</p>
                )}
                <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">
                  {category.description || 'Verified local service support billed transparently by the hour.'}
                </p>
                <div className="flex items-center gap-1 mt-3 text-blue-600 text-xs font-medium opacity-80 group-hover:opacity-100 transition-opacity">
                  {t('View & Book', 'देखें व बुक करें')} <ArrowRight className="w-3 h-3" />
                </div>
              </Link>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 }}
          className="text-center mt-10 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            href="/services"
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-50 text-blue-700 rounded-xl font-semibold hover:bg-blue-100 transition-colors"
          >
            {t('Explore All Services', 'सभी सेवाएँ देखें')}
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/post-job"
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-700 text-white rounded-xl font-semibold hover:bg-blue-800 transition-colors"
          >
            {t('Book a Worker Now', 'अभी कामगार बुक करें')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
