import type { WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

/**
 * Whether a change renumbers or removes a published week. The server keeps the published status by week number, so
 * either would move "published" onto other content. A week is told apart by its `days` list, which renumbering keeps.
 * Editing a week's own content, which gives it a new list, is allowed.
 */
export function changesPublishedWeek(before: WeeksDoc, after: WeeksDoc, published: ReadonlySet<number>): boolean {
  if (before === after || published.size === 0) {
    return false;
  }
  const oldNumbers = new Map(before.weeks.map((week) => [week.days, week.weekNumber]));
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
    const slidIn = now.days !== week.days && oldNumbers.has(now.days);
    const movedAway = after.weeks.some((candidate) => candidate.days === week.days && candidate.weekNumber !== number);
    return slidIn || movedAway;
  });
}
