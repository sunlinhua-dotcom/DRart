'use client';

import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import { ConfirmProvider } from './ConfirmProvider';
import { MarkActionsProvider } from './MarkActionsContext';

export default function Providers({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Session | null;
}) {
  return (
    <SessionProvider session={session}>
      <ConfirmProvider>
        <MarkActionsProvider>
          {children}
        </MarkActionsProvider>
      </ConfirmProvider>
    </SessionProvider>
  );
}