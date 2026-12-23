'use client';

import { usePathname } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { InstallPwaBanner } from '@/components/pwa/InstallPwaBanner';
import { PermissionsGateModal } from '@/components/pwa/PermissionsGateModal';

const APP_ROUTE_EXACT = new Set([
  '/app',
  '/post-job',
  '/find-a-worker',
  '/my-jobs',
  '/profile',
  '/notifications',
  '/login',
  '/become-a-worker/register',
  '/become-a-worker/status',
  '/become-a-worker/dashboard',
]);

const APP_ROUTE_PREFIXES = ['/app/', '/jobs/', '/workers/'];

export function isAppModeRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (APP_ROUTE_EXACT.has(pathname)) return true;
  return APP_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAppRoute = isAppModeRoute(pathname);
  const isWebsitePage = !isAppRoute;
  const showRoleBarPadding = isAppRoute && !pathname?.startsWith('/login');

  return (
    <div className={isAppRoute ? 'min-h-screen bg-slate-50' : 'min-h-screen bg-white'}>
      <Header isWebsitePage={isWebsitePage} />
      <main
        className={
          isAppRoute
            ? `min-h-screen pb-24 lg:pb-8 ${showRoleBarPadding ? 'pt-11' : ''}`
            : 'min-h-screen'
        }
      >
        {children}
      </main>
      {isWebsitePage && <Footer />}
      {(isAppRoute || pathname === '/download-app') && <InstallPwaBanner />}
      {isAppRoute && pathname !== '/login' && <PermissionsGateModal />}
      {isAppRoute && <MobileBottomNav />}
    </div>
  );
}
