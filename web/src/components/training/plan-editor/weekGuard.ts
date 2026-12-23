import { weekIdentity, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

/**
 * Whether a change renumbers or removes a published week. The server keeps the published status by week number, so
 * either would move "published" onto other content. A week is told apart by {@link weekIdentity}, which renumbering and
 * saving keep. Editing a week's own content is allowed.
 */
export function changesPublishedWeek(before: WeeksDoc, after: WeeksDoc, published: ReadonlySet<number>): boolean {
  if (before === after || published.size === 0) {
    return false;
  }
  const oldNumbers = new Map(before.weeks.map((week) => [weekIdentity(week), week.weekNumber]));
  return before.weeks.some((week) => {
    const number = week.weekNumber ?? 0;
    if (!published.has(number)) {
      return false;
    }
    const now = after.weeks.find((candidate) => candidate.weekNumber === number);
    if (!now) {
      return true;
    }
    // Another week slid into this number, or this one turned up under a different one.
    const slidIn = weekIdentity(now) !== weekIdentity(week) && oldNumbers.has(weekIdentity(now));
    const movedAway = after.weeks.some((candidate) => weekIdentity(candidate) === weekIdentity(week) && candidate.weekNumber !== number);
    return slidIn || movedAway;
  });
}
