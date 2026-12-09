import { useEffect, useRef, useState } from 'react';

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
  const count = conflicts.length + dropped.length;
  const [open, setOpen] = useState(count > 0);
  const seen = useRef(count);

  useEffect(() => {
    if (count > seen.current) setOpen(true);
    if (count === 0) setOpen(false);
    seen.current = count;
  }, [count]);

  if (count === 0) return null;

  const acknowledge = () => {
    setOpen(false);
    void clear();
  };

  return <SyncNoticeSheet visible={open} onClose={() => setOpen(false)} onAcknowledge={acknowledge} />;
}
