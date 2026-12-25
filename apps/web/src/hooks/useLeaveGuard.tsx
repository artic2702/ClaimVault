import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui';

/**
 * While `active`, links on the page and closing the tab ask before leaving.
 * The browser's own Back button cannot be stopped this way.
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter();
  const [leavingTo, setLeavingTo] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]');
      const opensElsewhere =
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey;
      if (!link || opensElsewhere) return;
      event.preventDefault();
      event.stopPropagation();
      setLeavingTo(link.getAttribute('href'));
    };
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [active]);

  return {
    leave: (href: string) => (active ? setLeavingTo(href) : router.push(href)),
    dialog: (
      <Dialog
        open={leavingTo !== null}
        danger
        title="Leave without saving?"
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onClose={() => setLeavingTo(null)}
        onConfirm={() => router.push(leavingTo!)}
      >
        <p>What you typed on this page will be lost.</p>
      </Dialog>
    ),
  };
}
