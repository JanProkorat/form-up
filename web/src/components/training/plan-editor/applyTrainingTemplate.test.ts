import { describe, expect, it } from 'vitest';
import { applyTrainingTemplate, needsTemplateConfirmation } from '@/components/training/plan-editor/applyTrainingTemplate';
import { docFromPlan } from '@/components/training/plan-editor/clientPlanDoc';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { blankPlan, planWeek, supersetSession, trainingPlan } from '@/test/clientTrainingEditor';
import { session } from '@/test/trainingTemplateEditor';

const template = {
  trainingDays: [2, 4],
  weeks: [1, 2].map((weekNumber) => ({
    weekNumber,
    days: [{ dayOfWeek: 2, sessions: [session(`t-${weekNumber}`, `T${weekNumber}`, 1)] }],
  })),
};
const names = (doc: ReturnType<typeof docFromPlan>) =>
  doc.weeks.map((week) => (week.days ?? []).flatMap((day) => day.sessions ?? []).map((item) => item.name));
const NONE: ReadonlySet<number> = new Set();

describe('applyTrainingTemplate', () => {
  const plan = docFromPlan(
    trainingPlan({ weeks: [planWeek(1, { 1: [supersetSession()] }), planWeek(2), planWeek(3), planWeek(4), planWeek(5)] }),
  );

  it('fills every draft week in order, starting over, and leaves published weeks', () => {
    const published = new Set([1]);
    const next = applyTrainingTemplate(plan, template, published, true);
    expect(names(next)).toEqual([['Supersets'], ['T1'], ['T2'], ['T1'], ['T2']]);
    expect(changesPublishedWeek(plan, next, published)).toBe(false);
    expect(next.trainingDays).toEqual([1, 3]);
  });

  it('gives copies their own session ids', () => {
    const next = applyTrainingTemplate(plan, template, NONE, false);
    const ids = next.weeks.flatMap((week) => (week.days ?? []).flatMap((day) => (day.sessions ?? []).map((item) => item.sessionId)));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('t-1');
  });

  it("takes the template's training days into a plan without any, and asks nothing of an empty plan", () => {
    const blank = docFromPlan(blankPlan());
    expect(needsTemplateConfirmation(blank, NONE)).toBe(false);
    expect(applyTrainingTemplate(blank, template, NONE, false).trainingDays).toEqual([2, 4]);
    expect(needsTemplateConfirmation(plan, NONE)).toBe(true);
    expect(needsTemplateConfirmation(blank, new Set([1]))).toBe(true);
  });
});
