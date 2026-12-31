import { describe, expect, it } from 'vitest';
import type { ClientPlanItem } from '@/api/generated';
import { planLastPlanWalk, resolveLastPlan, type LastPlanCandidate } from '@/components/client-detail/plan-tab/lastPlan';
import {
  buildTimelineBars,
  buildTimelineModel,
  formatDayMonth,
  formatDayRange,
  parseCalendarDate,
  type TimelineBar,
} from '@/components/client-detail/plan-tab/planView';

const day = (iso: string) => parseCalendarDate(iso)!;
const iso = (date: Date | undefined) => date?.toISOString().slice(0, 10);
const TODAY = day('2026-11-19');

const item = (planId: string, status: string, periodStart?: string, periodEnd?: string): ClientPlanItem => ({
  planId,
  planType: 'Training',
  status,
  periodStart,
  periodEnd,
});

const candidate = (
  planId: string,
  start: string,
  end?: string,
  state: LastPlanCandidate['state'] = 'ready',
): LastPlanCandidate => ({
  plan: item(planId, 'Archived', start),
  start: day(start),
  end: end ? day(end) : undefined,
  state,
});

const ids = (plans: ClientPlanItem[]) => plans.map((p) => p.planId);

describe('planLastPlanWalk', () => {
  it('lists started plans newest first, up to the first completed plan that ran', () => {
    const walk = planLastPlanWalk(
      [
        item('old', 'Archived', '2026-07-06'),
        item('done', 'Completed', '2026-09-07', '2026-10-04'),
        item('never-ran', 'Completed', '2026-10-12', '2026-10-05'),
        item('archived', 'Archived', '2026-10-19'),
        item('future', 'Archived', '2026-12-07'),
        item('undated', 'Archived'),
      ],
      TODAY,
    );

    expect(ids(walk.chain)).toEqual(['archived', 'done']);
    expect(walk.fallback?.planId).toBe('archived');
  });

  it('keeps five archived candidates and still reaches the completed plan behind them', () => {
    const archived = [1, 2, 3, 4, 5, 6].map((n) => item(`a${n}`, 'Archived', `2026-10-${String(20 - n).padStart(2, '0')}`));

    const walk = planLastPlanWalk([...archived, item('done', 'Completed', '2026-09-07', '2026-10-04')], TODAY);

    expect(ids(walk.chain)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'done']);
  });

  it('falls back to the first past plan when none has started', () => {
    const walk = planLastPlanWalk([item('future', 'Archived', '2026-12-07')], TODAY);

    expect(walk.chain).toEqual([]);
    expect(walk.fallback?.planId).toBe('future');
  });
});

describe('resolveLastPlan', () => {
  const resolve = (chain: LastPlanCandidate[], fallback = chain[0]) => {
    const result = resolveLastPlan(chain, fallback);
    return [result.status, result.plan?.planId, iso(result.end)];
  };

  it('passes over a newer plan that never ran', () => {
    expect(resolve([candidate('superseded', '2026-10-19', '2026-10-12'), candidate('ran', '2026-09-07', '2026-10-18')]))
      .toEqual(['ready', 'ran', '2026-10-18']);
  });

  it('waits for a pending candidate, but ignores one behind the plan that qualified', () => {
    expect(resolve([candidate('a', '2026-10-19', undefined, 'pending'), candidate('b', '2026-09-07', '2026-10-18')]))
      .toEqual(['pending', undefined, undefined]);
    expect(resolve([candidate('a', '2026-10-19', '2026-11-01'), candidate('b', '2026-09-07', undefined, 'failed')]))
      .toEqual(['ready', 'a', '2026-11-01']);
  });

  it('takes a failed candidate as the last plan with an unknown end', () => {
    expect(resolve([candidate('a', '2026-10-19', undefined, 'failed'), candidate('b', '2026-09-07', '2026-10-18')]))
      .toEqual(['error', 'a', undefined]);
  });

  it('falls back with the known end even when it precedes the start', () => {
    expect(resolve([candidate('a', '2026-10-19', '2026-10-12')])).toEqual(['ready', 'a', '2026-10-12']);
  });
});

describe('buildTimelineBars', () => {
  it('gives a plan completed on its first day a one-day bar, with the open gap from the next day', () => {
    const bars = buildTimelineBars([item('one-day', 'Completed', '2026-11-02', '2026-11-02')], {}, TODAY);

    expect(bars.map((b) => [b.planId, iso(b.start), iso(b.end), b.weeks])).toEqual([
      ['one-day', '2026-11-02', '2026-11-03', 1],
    ]);
    const gap = buildTimelineModel(bars, TODAY, 0, day('2026-11-02'))?.items.find((i) => i.kind === 'gap' && i.open);
    expect([iso(gap?.start), iso(gap?.end)]).toEqual(['2026-11-03', '2026-11-19']);
  });

  it('gives no bar to a plan that ended before its start', () => {
    expect(buildTimelineBars([item('never-ran', 'Completed', '2026-11-02', '2026-11-01')], {}, TODAY)).toEqual([]);
  });
});

describe('buildTimelineModel open gap', () => {
  const bar = (start: string, lastDay: string): TimelineBar => ({
    planId: start,
    name: start,
    status: 'Completed',
    start: day(start),
    end: day(new Date(day(lastDay).getTime() + 86_400_000).toISOString()),
    endUnknown: false,
    weeks: 1,
  });
  const openGap = (bars: TimelineBar[], after?: string, offset = 0) => {
    const gap = buildTimelineModel(bars, TODAY, offset, after ? day(after) : undefined)?.items.find(
      (i) => i.kind === 'gap' && i.open,
    );
    return gap ? [iso(gap.start), iso(gap.end)] : undefined;
  };

  it('is left out unless asked for', () => {
    expect(openGap([bar('2026-10-05', '2026-11-01')])).toBeUndefined();
  });

  it('runs from the day after the end to today, even when short', () => {
    expect(openGap([bar('2026-10-05', '2026-11-15')], '2026-11-15')).toEqual(['2026-11-16', '2026-11-19']);
  });

  it('is left out when that day is today or later', () => {
    expect(openGap([bar('2026-10-05', '2026-11-18')], '2026-11-18')).toBeUndefined();
  });

  it('starts after an overlapping plan that ended later', () => {
    expect(openGap([bar('2026-10-05', '2026-11-01'), bar('2026-09-07', '2026-11-08')], '2026-11-01'))
      .toEqual(['2026-11-09', '2026-11-19']);
  });

  it('survives a window that starts inside it', () => {
    expect(openGap([bar('2026-05-04', '2026-05-31')], '2026-05-31', 3)).toEqual(['2026-06-01', '2026-11-19']);
  });

  it('is not invented without any bar', () => {
    expect(buildTimelineModel([], TODAY, 0, day('2026-11-01'))).toBeUndefined();
  });
});

describe('formatDayMonth', () => {
  it('adds the year only when it differs from today’s', () => {
    expect(formatDayMonth(day('2026-11-08'), 'en', TODAY)).toBe('Nov 8');
    expect(formatDayMonth(day('2025-12-28'), 'en', TODAY)).toBe('Dec 28, 2025');
    expect(formatDayRange(day('2026-09-28'), day('2026-11-08'), 'en', TODAY)).toBe('Sep 28 – Nov 8');
    expect(formatDayRange(day('2025-12-01'), day('2026-01-04'), 'en', TODAY)).toBe('Dec 1, 2025 – Jan 4, 2026');
  });
});
