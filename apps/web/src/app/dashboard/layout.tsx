'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, type ReactNode } from 'react';
import { LoadError } from '@/components/LoadError';
import {
  OfflineBanner,
  OfflineGuard,
  OfflineSaver,
} from '@/components/OfflineGuard';
import { ToastProvider } from '@/components/ToastProvider';
import { BottomNav, SideNav, Skeleton, type NavId } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useReminders } from '@/hooks/useReminders';

function currentTab(pathname: string): NavId | undefined {
  if (pathname === '/dashboard') return 'home';
  if (pathname === '/dashboard/items/new') return 'add';
  if (pathname.startsWith('/dashboard/items')) return 'items';
  if (pathname.startsWith('/dashboard/alerts')) return 'alerts';
  if (/^\/dashboard\/(profile|vaults|join)/.test(pathname)) return 'profile';
}

function CurrentSideNav() {
  const { data } = useReminders();
  return <SideNav current={currentTab(usePathname())} alerts={data?.unread} />;
}

const BOTTOM_NAV_PAGES = [
  '/dashboard',
  '/dashboard/items',
  '/dashboard/alerts',
  '/dashboard/profile',
];

/** Other pages have their own bar with a back button instead. */
function CurrentBottomNav() {
  const pathname = usePathname();
  const { data } = useReminders();
  if (!BOTTOM_NAV_PAGES.includes(pathname)) return null;
  return <BottomNav current={currentTab(pathname)} alerts={data?.unread} />;
}

function Loading() {
  return (
    <div className="cv-page cv-late">
      <Skeleton rows={4} height={84} />
    </div>
  );
}

/**
 * The page renders straight away, while the account is still loading. That
 * keeps navigation instant, and is safe because the API guards all the data.
 */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, isLoading, isError, refetch } = useCurrentUser();
  const isGuest = !isLoading && !isError && !user;

  useEffect(() => {
    if (isGuest) router.replace('/login');
  }, [isGuest, router]);

  return (
    <div className="cv-app">
      <ToastProvider>
        <OfflineGuard>
          <Suspense>
            <OfflineSaver />
          </Suspense>
          <Suspense fallback={<SideNav />}>
            <CurrentSideNav />
          </Suspense>
          <main>
            <OfflineBanner />
            {isError ? (
              <div className="cv-page">
                <LoadError
                  title="ClaimVault didn’t load"
                  onRetry={() => refetch()}
                />
              </div>
            ) : isGuest ? (
              <Loading />
            ) : (
              <Suspense fallback={<Loading />}>{children}</Suspense>
            )}
          </main>
          <Suspense>
            <CurrentBottomNav />
          </Suspense>
        </OfflineGuard>
      </ToastProvider>
    </div>
  );
}
