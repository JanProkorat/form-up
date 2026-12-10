import { useState } from 'react';

import { usePhotoRequestLists } from '@/components/photoRequest/hooks';
import { useSubmittedQuestionnaires } from '@/hooks/useSubmittedQuestionnaires';

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Done lately" looks this many days back. */
export const DONE_LATELY_DAYS = 30;

const isRecent = (value: string | undefined, now: number): boolean => {
  const time = value ? Date.parse(value) : Number.NaN;
  return !Number.isNaN(time) && time <= now && now - time <= DONE_LATELY_DAYS * DAY_MS;
};

/** Forms sent and photo requests completed in the last 30 days; null until either list has answered. */
export function useDoneLately(): number | null {
  const submitted = useSubmittedQuestionnaires();
  const lists = usePhotoRequestLists();
  // Read once on mount: render must stay pure, and a 30-day window does not need a ticking clock.
  const [now] = useState(() => Date.now());
  if (submitted.data === undefined && lists.data === undefined) return null;

  const forms = (submitted.data ?? []).reduce(
    (total, coach) => total + (coach.responses ?? []).filter((response) => isRecent(response.submittedAt, now)).length,
    0,
  );
  const photos = (lists.data?.completed ?? []).filter((request) => isRecent(request.completedAt, now)).length;
  return forms + photos;
}
