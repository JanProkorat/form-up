import { useState } from 'react';

import { SyncNoticeSheet } from '@/components/offline/SyncNoticeSheet';
import { useDroppedEntries, useOutboxStore, useSyncConflicts } from '@/stores/outbox';

/**
 * Opens the sync notice sheet by itself when offline writes did not go through as the client made them.
 * Tap-away or the X closes it and keeps the notice until the set of notices changes; "Got it" clears it for good.
 */
export function SyncNoticeCard() {
  const conflicts = useSyncConflicts();
  const dropped = useDroppedEntries();
  const clear = useOutboxStore((state) => state.clearSyncNotices);
  // Identifies the current notices; a closed sheet reopens only when this changes.
  const key = [...conflicts.map((conflict) => conflict.id), ...dropped.map((entry) => entry.id)].join('|');
  const [closedKey, setClosedKey] = useState<string | null>(null);

  if (key === '') return null;

  return (
    <SyncNoticeSheet
      visible={closedKey !== key}
      onClose={() => setClosedKey(key)}
      onAcknowledge={() => {
        setClosedKey(key);
        void clear();
      }}
    />
  );
}
