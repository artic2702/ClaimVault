'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect, type MouseEvent, type ReactNode } from 'react';
import { useToast } from '@/components/ToastProvider';
import { Banner } from '@/components/ui';
import { useIsOffline } from '@/lib/connection';
import { savePageForOffline } from '@/lib/service-worker';

/** Links to forms, and buttons that change something. As in screens.css. */
const NEEDS_CONNECTION =
  'a[href$="/new"], a[href$="/edit"], a[href*="/services/"], a[href*="/warranties/"], [data-needs-connection]';

/** Without a connection: saved items can be read, but nothing changed. */
export function OfflineGuard({ children }: { children: ReactNode }) {
  const isOffline = useIsOffline();
  const toast = useToast();

  const onClickCapture = (event: MouseEvent) => {
    if (!isOffline) return;
    if (!(event.target as Element).closest(NEEDS_CONNECTION)) return;
    event.preventDefault();
    event.stopPropagation();
    toast('You’re offline. Connect to add or change something.');
  };

  return (
    <div
      className="cv-shell"
      data-offline={isOffline || undefined}
      onClickCapture={onClickCapture}
    >
      {children}
    </div>
  );
}

/** Saves each page that is opened, for later without a connection. */
export function OfflineSaver() {
  const pathname = usePathname();
  useEffect(() => {
    void savePageForOffline(pathname);
  }, [pathname]);
  return null;
}

const TRY_AGAIN_EVERY = 15_000;

export function OfflineBanner() {
  const isOffline = useIsOffline();
  const queryClient = useQueryClient();
  // The browser doesn't always notice that the internet is back, such as when
  // the wifi never went away. Asking again shows it.
  useEffect(() => {
    if (!isOffline) return;
    const askAgain = () => void queryClient.invalidateQueries();
    const timer = setInterval(askAgain, TRY_AGAIN_EVERY);
    window.addEventListener('online', askAgain);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', askAgain);
    };
  }, [isOffline, queryClient]);

  return (
    isOffline && (
      <div className="cv-offline">
        <Banner kind="offline">You’re offline, showing saved items</Banner>
      </div>
    )
  );
}
