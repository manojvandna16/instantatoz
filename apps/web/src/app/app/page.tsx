import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loader2 } from 'lucide-react';
import { AppHomeClient } from '@/components/home/AppHomeClient';
import { siteConfig } from '@/config/site';

export const metadata: Metadata = {
  title: `App | ${siteConfig.name}`,
  description:
    'Instantatoz WebApp: Book verified local workers by district & block or open your Worker Duty Dashboard.',
};

export default function PwaAppHomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center bg-slate-50">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <AppHomeClient />
    </Suspense>
  );
}
