'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Menu,
  X,
  LogIn,
  User,
  Home,
  PlusCircle,
  ClipboardList,
  Briefcase,
  MapPin,
  ChevronDown,
  Smartphone,
  Info,
  Rocket,
  Wallet,
  Clock,
  ShoppingBag,
  HardHat,
  ArrowLeftRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang, LangSwitchPill } from '@/components/providers/LanguageProvider';
import { usePwa } from '@/components/providers/PwaProvider';
import { useRoleMode } from '@/components/providers/RoleModeProvider';
import { NotificationsBell } from '@/components/notifications/NotificationsBell';

export function Header({ isWebsitePage = true }: { isWebsitePage?: boolean }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [currentTabParam, setCurrentTabParam] = useState('');
  const pathname = usePathname();
  const { user, loading: authLoading } = useAuth();
  const { t } = useLang();
  const { handleLetsStart } = usePwa();
  const { roleMode, setRoleMode, isApprovedWorker, workerProfile } = useRoleMode();

  useEffect(() => {
    const syncSearch = () => {
      if (typeof window === 'undefined') return;
      const tab = new URLSearchParams(window.location.search).get('tab') || '';
      setCurrentTabParam(tab);
    };
    syncSearch();
    window.addEventListener('popstate', syncSearch);
    return () => window.removeEventListener('popstate', syncSearch);
  }, [pathname]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  const appDesktopTabs =
    roleMode === 'worker'
      ? isApprovedWorker
        ? [
            { label: t('Duty & Jobs', 'काम व ड्यूटी'), href: '/become-a-worker/dashboard', icon: Briefcase, exact: true },
            { label: t('App Home', 'ऐप होम'), href: '/app', icon: Home, exact: true },
            { label: t('Wallet', 'वॉलेट'), href: '/become-a-worker/dashboard?tab=wallet', icon: Wallet, exact: true },
            { label: t('My Bookings', 'मेरी बुकिंग'), href: '/my-jobs', icon: ClipboardList, exact: false },
          ]
        : [
            { label: t('App Home', 'ऐप होम'), href: '/app', icon: Home, exact: true },
            {
              label: workerProfile ? t('Verification Status', 'सत्यापन स्थिति') : t('Join as Worker', 'Worker बनें'),
              href: workerProfile ? '/become-a-worker/status' : '/become-a-worker/register',
              icon: Clock,
              exact: false,
            },
          ]
      : [
          { label: t('App Home', 'ऐप होम'), href: '/app', icon: Home, exact: true },
          { label: t('Book', 'बुक करें'), href: '/post-job', icon: PlusCircle, exact: false },
          { label: t('Nearby', 'आस-पास'), href: '/find-a-worker', icon: MapPin, exact: false },
          { label: t('Bookings', 'बुकिंग'), href: '/my-jobs', icon: ClipboardList, exact: false },
        ];

  const websiteMainLinks = [
    { label: t('Home', 'होम'), href: '/' },
    { label: t('Services', 'सेवाएँ'), href: '/services' },
    { label: t('How It Works', 'कैसे काम करता है'), href: '/how-it-works' },
    { label: t('Pricing', 'रेट'), href: '/pricing' },
    { label: t('About Us', 'हमारे बारे में'), href: '/about-us' },
  ];

  const websiteMoreLinks = [
    { label: t('Download / Install WebApp', 'वेब ऐप डाउनलोड करें'), href: '/download-app' },
    { label: t('Safety', 'सुरक्षा'), href: '/safety' },
    { label: t('FAQ', 'सवाल-जवाब'), href: '/faq' },
    { label: t('Support', 'सहायता'), href: '/support' },
    { label: t('Contact Us', 'संपर्क करें'), href: '/contact-us' },
  ];

  if (!isWebsitePage) {
    return (
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200/80 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
        <div className="max-w-5xl mx-auto px-3 sm:px-5">
          <div className="flex items-center justify-between h-14">
            <Link href="/app" className="flex items-center gap-2 shrink-0" aria-label="Instantatoz App Home">
              <img src="/brand/shield.png" alt="InstantAtoz" className="w-8 h-8 object-contain shrink-0" />
              <div className="leading-tight">
                <span className="font-plus-jakarta font-bold text-base sm:text-lg tracking-tight block">
                  <span className="text-[#0F1E36]">Instant</span>
                  <span className="text-[#2563EB]">Atoz</span>
                </span>
                <span
                  className={cn(
                    'text-[10px] font-bold block -mt-0.5',
                    roleMode === 'worker' ? 'text-emerald-600' : 'text-blue-600'
                  )}
                >
                  {roleMode === 'worker' ? t('Worker Mode', 'Worker मोड') : t('Customer Mode', 'Customer मोड')}
                </span>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-2xl" aria-label="App navigation">
              {appDesktopTabs.map((tab) => {
                const Icon = tab.icon;
                const [tabBasePath, tabQuery] = tab.href.split('?');
                const expectedTab = tabQuery ? new URLSearchParams(tabQuery).get('tab') || '' : '';
                const active = expectedTab
                  ? pathname === tabBasePath && currentTabParam === expectedTab
                  : tab.href === '/become-a-worker/dashboard' && tab.exact
                    ? pathname === '/become-a-worker/dashboard' && currentTabParam !== 'wallet'
                    : tab.exact
                      ? pathname === tab.href
                      : pathname === tab.href ||
                        pathname?.startsWith(`${tab.href}/`) ||
                        (tab.href === '/become-a-worker/dashboard' && pathname?.startsWith('/become-a-worker/')) ||
                        (tab.href === '/my-jobs' && pathname?.startsWith('/jobs/'));

                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    onClick={() => setCurrentTabParam(expectedTab)}
                    className={cn(
                      'flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all',
                      active
                        ? roleMode === 'worker'
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'bg-white text-blue-700 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5">
              <LangSwitchPill compact />
              {!authLoading && user && <NotificationsBell />}
              {!authLoading && (
                user ? (
                  <Link
                    href="/profile"
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-800 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-blue-600" />
                    <span>{user.displayName?.split(' ')[0] || t('Profile', 'प्रोफ़ाइल')}</span>
                  </Link>
                ) : (
                  <Link
                    href="/login?redirect=/app"
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{t('Login', 'लॉगिन')}</span>
                  </Link>
                )
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition-colors"
                aria-label="Open app menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Visual Top Role Switcher Strip (stays in Worker mode persistently until user switches back) */}
        {!pathname?.startsWith('/login') && (
          <div
            className={cn(
              'border-t transition-colors',
              roleMode === 'worker'
                ? 'bg-gradient-to-r from-emerald-50 via-white to-emerald-50 border-emerald-200/80'
                : 'bg-gradient-to-r from-blue-50 via-white to-blue-50 border-blue-100/90'
            )}
          >
            <div className="max-w-5xl mx-auto px-3 sm:px-5 h-11 flex items-center justify-between gap-2">
              <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-gray-600 shrink-0">
                <ArrowLeftRight className="w-3.5 h-3.5 text-gray-400" />
                <span>{t('Active Mode:', 'मोड चुनें:')}</span>
              </div>

              <div
                role="group"
                aria-label={t('Switch between Customer Mode and Worker Mode', 'Customer और Worker मोड बदलें')}
                className="flex-1 sm:flex-none sm:w-[340px] bg-slate-100/95 border border-gray-200/90 rounded-full p-0.5 grid grid-cols-2 gap-0.5 shadow-inner mx-auto sm:mx-0"
              >
                <button
                  type="button"
                  aria-pressed={roleMode === 'customer'}
                  onClick={() => setRoleMode('customer')}
                  className={cn(
                    'h-8 px-2.5 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap',
                    roleMode === 'customer'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  {roleMode === 'customer' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                  )}
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('Customer', 'ग्राहक')}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={roleMode === 'worker'}
                  onClick={() => setRoleMode('worker')}
                  className={cn(
                    'h-8 px-2.5 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap',
                    roleMode === 'worker'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  {roleMode === 'worker' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                  )}
                  <HardHat className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('Worker', 'कामगार')}</span>
                  {roleMode === 'worker' && user && !isApprovedWorker && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-400 text-amber-950 text-[9px] font-extrabold leading-tight">
                      {t('Verify', 'जाँच')}
                    </span>
                  )}
                </button>
              </div>

              <div className="hidden md:flex items-center gap-1.5 text-[11px] font-semibold shrink-0">
                {roleMode === 'worker' ? (
                  isApprovedWorker ? (
                    <span className="text-emerald-700 bg-emerald-100/80 px-2.5 py-1 rounded-full">
                      ● {t('Approved Worker Mode', 'सत्यापित Worker मोड')}
                    </span>
                  ) : (
                    <span className="text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-full">
                      ⏳ {t('Admin Approval Required', 'Admin स्वीकृति बाकी')}
                    </span>
                  )
                ) : (
                  <span className="text-blue-700 bg-blue-100/80 px-2.5 py-1 rounded-full">
                    ● {t('Booking Services', 'सेवा बुक करें')}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {mobileOpen && (
          <div className="bg-white border-t border-gray-100 shadow-xl">
            <div className="max-w-5xl mx-auto px-4 py-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Link href="/app" className="px-3 py-2.5 rounded-xl bg-slate-50 text-xs font-semibold text-gray-800">
                  🏠 {t('App Home', 'ऐप होम')}
                </Link>
                {roleMode === 'customer' ? (
                  <>
                    <Link href="/post-job" className="px-3 py-2.5 rounded-xl bg-blue-50 text-xs font-semibold text-blue-700">
                      ➕ {t('Book Worker', 'कामगार बुक करें')}
                    </Link>
                    <Link href="/my-jobs" className="px-3 py-2.5 rounded-xl bg-slate-50 text-xs font-semibold text-gray-800">
                      📋 {t('My Bookings', 'मेरी बुकिंग')}
                    </Link>
                  </>
                ) : isApprovedWorker ? (
                  <>
                    <Link href="/become-a-worker/dashboard" className="px-3 py-2.5 rounded-xl bg-emerald-50 text-xs font-semibold text-emerald-700">
                      👷 {t('Duty & Jobs', 'काम व ड्यूटी')}
                    </Link>
                    <Link href="/become-a-worker/dashboard?tab=wallet" className="px-3 py-2.5 rounded-xl bg-slate-50 text-xs font-semibold text-gray-800">
                      💰 {t('Wallet', 'वॉलेट')}
                    </Link>
                  </>
                ) : (
                  <Link
                    href={workerProfile ? '/become-a-worker/status' : '/become-a-worker/register'}
                    className="px-3 py-2.5 rounded-xl bg-amber-50 text-xs font-semibold text-amber-800"
                  >
                    ⏳ {workerProfile ? t('Verification Status', 'सत्यापन स्थिति') : t('Worker Form', 'रजिस्ट्रेशन फॉर्म')}
                  </Link>
                )}
              </div>
              <div className="border-t border-gray-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <Link href="/" className="font-semibold text-blue-600 hover:underline flex items-center gap-1">
                  <Info className="w-3.5 h-3.5" />
                  {t('Visit Main Website (instantatoz.online)', 'मुख्य वेबसाइट खोलें')}
                </Link>
                <Link href="/download-app" className="font-semibold text-gray-700 hover:underline">
                  {t('Install App Guide', 'ऐप इंस्टॉल गाइड')}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>
    );
  }

  // Normal Website Header (for /, /services, /about-us, /download-app, /become-a-worker, etc.)
  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        isScrolled
          ? 'bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100'
          : 'bg-white/80 backdrop-blur-xs border-b border-gray-100/40'
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center group shrink-0" aria-label="Instantatoz Home">
            <img
              src="/brand/logo.png"
              alt="InstantAtoz"
              className="h-9 sm:h-10 w-auto object-contain"
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
            {websiteMainLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap',
                  pathname === link.href ? 'text-blue-700 bg-blue-50' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                )}
              >
                {link.label}
              </Link>
            ))}

            <div className="relative">
              <button
                onClick={() => setMoreOpen(!moreOpen)}
                className="flex items-center gap-1 px-3.5 py-2 rounded-lg text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50 transition-colors"
                aria-expanded={moreOpen}
                aria-haspopup="true"
              >
                {t('More', 'अधिक')}
                <ChevronDown className={cn('w-4 h-4 transition-transform', moreOpen && 'rotate-180')} />
              </button>
              {moreOpen && (
                <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50">
                  {websiteMoreLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="block px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-blue-700 transition-colors"
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <LangSwitchPill compact />
            <Link
              href="/become-a-worker"
              className="px-3.5 py-2 text-xs xl:text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              {t('Become a Worker', 'Worker बनें')}
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs xl:text-sm font-semibold text-white bg-blue-600 rounded-full hover:bg-blue-700 transition-colors shadow-md shadow-blue-200 whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              {t('Open WebApp', 'वेब ऐप खोलें')}
            </Link>
            {!authLoading && (
              user ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-1.5 px-3 py-2 text-xs xl:text-sm font-semibold text-gray-700 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors whitespace-nowrap"
                >
                  <User className="w-4 h-4" />
                  {t('Profile', 'प्रोफ़ाइल')}
                </Link>
              ) : (
                <Link
                  href="/login?redirect=/app"
                  className="flex items-center gap-1.5 px-3 py-2 text-xs xl:text-sm font-semibold text-gray-700 border border-gray-200 rounded-full hover:bg-gray-50 transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  {t('Login', 'लॉगिन')}
                </Link>
              )
            )}
          </div>

          <div className="lg:hidden flex items-center gap-1.5">
            <LangSwitchPill compact />
            <Link
              href="/app"
              className="px-3 py-1.5 rounded-full bg-blue-600 text-white text-xs font-semibold"
            >
              {t('Open App', 'ऐप खोलें')}
            </Link>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
              aria-label="Toggle mobile menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-gray-100 shadow-lg max-h-[80vh] overflow-y-auto">
          <div className="max-w-7xl mx-auto px-4 py-4 space-y-1">
            {[...websiteMainLinks, ...websiteMoreLinks].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  pathname === link.href ? 'text-blue-700 bg-blue-50' : 'text-gray-700 hover:bg-gray-50'
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-3 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleLetsStart('/app');
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-blue-600 rounded-full hover:bg-blue-700"
              >
                <Rocket className="w-4 h-4" />
                {t("Let's Start (Download & Open App)", "Let's Start (ऐप खोलें / डाउनलोड करें)")}
              </button>
              <Link
                href="/become-a-worker"
                className="w-full flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full hover:bg-emerald-100"
              >
                {t('Become a Worker', 'Worker बनें')}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
