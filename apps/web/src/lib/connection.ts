import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let isShowingSaved = false;

/** The phone can be on wifi without internet: then only the answers tell. */
export function reportAnswer(isSaved: boolean) {
  if (isSaved === isShowingSaved) return;
  isShowingSaved = isSaved;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function useIsOffline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine || isShowingSaved,
    () => false,
  );
}
