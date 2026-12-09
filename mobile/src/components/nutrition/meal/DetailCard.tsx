import type { ReactNode } from 'react';

import { Card } from '@/components/ui';

/** Mix card for the content blocks of a detail screen. */
export function DetailCard({ children }: { children: ReactNode }) {
  return (
    <Card padded>
      {children}
    </Card>
  );
}
