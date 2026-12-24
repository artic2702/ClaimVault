'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, type ReactNode } from 'react';
import { LoadError } from '@/components/LoadError';
import { ToastProvider } from '@/components/ToastProvider';
import { BottomNav, SideNav, Skeleton, type NavId } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';

function currentTab(pathname: string): NavId | undefined {
  if (pathname === '/dashboard') return 'home';
  if (pathname === '/dashboard/items/new') return 'add';
  if (pathname.startsWith('/dashboard/items')) return 'items';
  if (pathname.startsWith('/dashboard/alerts')) return 'alerts';
  if (pathname.startsWith('/dashboard/profile')) return 'profile';
}

function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, isError, refetch } = useCurrentUser();

  useEffect(() => {
    if (!isLoading && !isError && !user) {
      router.replace('/login');
    }
  }, [isLoading, isError, user, router]);

  if (isError) {
    return (
      <main className="cv-page">
        <LoadError title="ClaimVault didn’t load" onRetry={() => refetch()} />
      </main>
    );
  }
  if (!user) return <Loading />;

  const tab = currentTab(pathname);
  // Item pages have their own bar with a back button instead.
  const hasBottomNav =
    pathname === '/dashboard/items' || (tab !== 'items' && tab !== 'add');

  return (
    <ToastProvider>
      <div className="cv-shell">
        <SideNav current={tab} />
        <main>{children}</main>
        {hasBottomNav && <BottomNav current={tab} />}
      </div>
    </ToastProvider>
  );
}

function Loading() {
  return (
    <main className="cv-page cv-late">
      <Skeleton rows={4} height={84} />
    </main>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cv-app">
      <Suspense fallback={<Loading />}>
        <Shell>{children}</Shell>
      </Suspense>
    </div>
  );
}
