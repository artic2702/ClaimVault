'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { listenForInstall } from '@/lib/install';
import { registerServiceWorker } from '@/lib/service-worker';

/** Makes the app installable, and able to show notifications. */
export function ServiceWorker() {
  const queryClient = useQueryClient();
  useEffect(() => listenForInstall(), []);
  useEffect(() => {
    // Missing without https. The app works without it.
    if (!('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    // On the first visit the data came before the service worker could save
    // it, so it is asked for once more.
    const isFirstVisit = !serviceWorker.controller;
    const onControl = () => {
      if (!isFirstVisit) return;
      // Cancelled first: a request that is under way would not start again.
      void queryClient
        .cancelQueries()
        .then(() => queryClient.invalidateQueries());
    };
    serviceWorker.addEventListener('controllerchange', onControl, {
      once: true,
    });
    registerServiceWorker().catch(() => {});
    return () =>
      serviceWorker.removeEventListener('controllerchange', onControl);
  }, [queryClient]);
  return null;
}
