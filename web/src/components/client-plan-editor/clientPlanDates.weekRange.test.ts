import { describe, expect, it } from 'vitest';
import { formatWeekRange, planEndDate } from '@/components/client-plan-editor/clientPlanDates';

/** Intl separates a range with thin spaces; compare with plain ones. */
const range = (start: string, week: number) => formatWeekRange(start, week, 'en').replace(/\s+/g, ' ');

describe('formatWeekRange', () => {
  it('counts weeks across a year end', () => {
    expect(range('2026-12-28', 1)).toBe('Dec 28, 2026 – Jan 3, 2027');
    expect(range('2026-12-28', 2)).toBe('Jan 4 – 10');
    expect(planEndDate('2026-12-28', 2)).toBe('2027-01-10');
  });

  it('stays on Monday to Sunday across daylight-saving changes', () => {
    expect(range('2027-03-22', 1)).toBe('Mar 22 – 28');
    expect(range('2027-03-22', 2)).toBe('Mar 29 – Apr 4');
    expect(range('2027-10-25', 1)).toBe('Oct 25 – 31');
    expect(planEndDate('2027-10-25', 1)).toBe('2027-10-31');
  });

  it('reads a start sent with a time', () => {
    expect(range('2027-03-22T00:00:00Z', 1)).toBe('Mar 22 – 28');
  });
});
