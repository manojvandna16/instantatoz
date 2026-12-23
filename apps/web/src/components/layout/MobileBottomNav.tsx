'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Home, PlusCircle, ClipboardList, Briefcase, Wallet, User, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { useRoleMode } from '@/components/providers/RoleModeProvider';

interface NavTab {
  key: string;
  label: string;
  href: string;
  icon: any;
  matchExact?: boolean;
  primary?: boolean;
  emerald?: boolean;
}

function MobileBottomNavContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dashTabParam = searchParams.get('tab');
  const { user } = useAuth();
  const { t } = useLang();
  const { roleMode, isApprovedWorker, workerProfile } = useRoleMode();

  if (pathname?.startsWith('/login')) {
    return null;
  }

  // Bottom Work/Worker switch button removed — switching now lives prominently in the TOP role toggle bar.
  const tabs: NavTab[] =
    roleMode === 'worker'
      ? isApprovedWorker
        ? [
            {
              key: 'worker-jobs',
              label: t('Duty & Jobs', 'काम'),
              href: '/become-a-worker/dashboard',
              icon: Briefcase,
              primary: true,
              emerald: true,
            },
            {
              key: 'home',
              label: t('App Home', 'होम'),
              href: '/app',
              icon: Home,
              matchExact: true,
              emerald: true,
            },
            {
              key: 'wallet',
              label: t('Wallet', 'वॉलेट'),
              href: '/become-a-worker/dashboard?tab=wallet',
              icon: Wallet,
              matchExact: true,
              emerald: true,
            },
            {
              key: 'profile',
              label: user ? t('Account', 'प्रोफ़ाइल') : t('Login', 'लॉगिन'),
              href: user ? '/profile' : '/login?redirect=/app',
              icon: User,
              emerald: true,
            },
          ]
        : [
            {
              key: 'worker-status',
              label: workerProfile ? t('Status', 'स्थिति') : t('Register', 'फॉर्म'),
              href: !user
                ? '/login?redirect=/become-a-worker/register'
                : workerProfile
                  ? '/become-a-worker/status'
                  : '/become-a-worker/register',
              icon: Clock,
              primary: true,
              emerald: true,
            },
            {
              key: 'home',
              label: t('App Home', 'होम'),
              href: '/app',
              icon: Home,
              matchExact: true,
              emerald: true,
            },
            {
              key: 'profile',
              label: user ? t('Account', 'प्रोफ़ाइल') : t('Login', 'लॉगिन'),
              href: user ? '/profile' : '/login?redirect=/app',
              icon: User,
              emerald: true,
            },
          ]
      : [
          {
            key: 'home',
            label: t('App Home', 'होम'),
            href: '/app',
            icon: Home,
            matchExact: true,
          },
          {
            key: 'post',
            label: t('Book', 'बुक करें'),
            href: '/post-job',
            icon: PlusCircle,
            primary: true,
          },
          {
            key: 'jobs',
            label: t('Bookings', 'बुकिंग'),
            href: '/my-jobs',
            icon: ClipboardList,
          },
          {
            key: 'profile',
            label: user ? t('Account', 'प्रोफ़ाइल') : t('Login', 'लॉगिन'),
            href: user ? '/profile' : '/login?redirect=/app',
            icon: User,
          },
        ];

  const gridClass = tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <nav
      aria-label="Mobile app navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_16px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className={`grid ${gridClass} h-16 max-w-lg mx-auto px-1`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const cleanHrefPath = tab.href.split('?')[0];
          const isActive =
            tab.key === 'wallet'
              ? pathname === '/become-a-worker/dashboard' && dashTabParam === 'wallet'
              : tab.key === 'worker-jobs'
                ? pathname === '/become-a-worker/dashboard' && dashTabParam !== 'wallet'
                : tab.matchExact
                  ? pathname === cleanHrefPath
                  : pathname === cleanHrefPath ||
                    pathname?.startsWith(`${cleanHrefPath}/`) ||
                    (tab.key === 'jobs' && pathname?.startsWith('/jobs/'));

          return (
            <Link
              key={tab.key}
              href={tab.href}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                tab.primary
                  ? tab.emerald
                    ? 'text-emerald-700'
                    : 'text-blue-700'
                  : isActive
                    ? tab.emerald
                      ? 'text-emerald-700'
                      : 'text-blue-700'
                    : 'text-gray-500 hover:text-gray-900'
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-center rounded-full transition-colors',
                  tab.primary
                    ? tab.emerald
                      ? 'w-10 h-10 -mt-3 bg-emerald-600 text-white shadow-md shadow-emerald-200'
                      : 'w-10 h-10 -mt-3 bg-blue-600 text-white shadow-md shadow-blue-200'
                    : isActive
                      ? tab.emerald
                        ? 'w-8 h-7 bg-emerald-50 text-emerald-700'
                        : 'w-8 h-7 bg-blue-50 text-blue-700'
                      : 'w-8 h-7'
                )}
              >
                <Icon className={cn(tab.primary ? 'w-5 h-5' : 'w-4 h-4')} />
              </div>
              <span
                className={cn(
                  (tab.primary || isActive) &&
                    (tab.emerald ? 'font-semibold text-emerald-700' : 'font-semibold text-blue-700')
                )}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <MobileBottomNavContent />
    </Suspense>
  );
}
