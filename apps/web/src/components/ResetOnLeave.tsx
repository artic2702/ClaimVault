'use client';

import { Fragment, useLayoutEffect, useState, type ReactNode } from 'react';

/**
 * Clears everything typed or opened inside it when the user leaves the page.
 *
 * Next.js keeps recent pages alive but hidden, so without this an abandoned
 * form comes back filled in, including a password on a shared phone. Hiding a
 * page runs effect cleanups, and the new key starts the children afresh.
 */
export function ResetOnLeave({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((n) => n + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
