'use client';

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Toast } from '@/components/ui';

const ToastContext = createContext<(message: string) => void>(() => {});

/** Shows a short message for 4 seconds. It stays up when the page changes. */
export function useToast() {
  return use(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const show = useCallback((message: string) => setToast({ message }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      {toast && (
        <div className="cv-toastpos">
          <Toast>{toast.message}</Toast>
        </div>
      )}
    </ToastContext>
  );
}
