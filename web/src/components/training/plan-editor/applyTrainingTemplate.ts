import type { TrainingSession, TrainingTemplateWeek } from '@/api/generated';
import { previewApply } from '@/components/client-plan-editor/applyTemplate';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import { cloneSession, normalizeWeek, weekSessionCount, type LockSkips } from '@/components/training/templates/editor/templateEditorModel';

export interface TemplateContent {
  weeks: readonly TrainingTemplateWeek[];
  trainingDays: readonly number[];
}

/** An empty, unpublished plan is filled straight away; anything else asks first. */
export function needsTemplateConfirmation(doc: ClientPlanDoc, published: ReadonlySet<number>): boolean {
  return published.size > 0 || doc.weeks.some((week) => weekSessionCount(week) > 0);
}

/** Week `weekNumber` with the source week's notes and sessions, the sessions under fresh ids. */
function copyTemplateWeek(source: TrainingTemplateWeek | undefined, weekNumber: number): TrainingTemplateWeek {
  const week = normalizeWeek({ weekNumber, note: source?.note ?? undefined, days: source?.days ?? [] });
  const copy = (session: TrainingSession) => ({ ...cloneSession(session, 'keep'), order: session.order });
  return { ...week, days: (week.days ?? []).map((day) => ({ ...day, sessions: (day.sessions ?? []).map(copy) })) };
}

/** As when copying a week: past days stay, and on open days the locked sessions stay before the template's. */
function keepLocked(current: TrainingTemplateWeek, incoming: TrainingTemplateWeek, skips: LockSkips): TrainingTemplateWeek {
  const days = (incoming.days ?? []).map((day) => {
    const old = current.days?.find((candidate) => candidate.dayOfWeek === day.dayOfWeek);
    if (!old) {
      return day;
    }
    if (skips.day?.(current.weekNumber ?? 0, day.dayOfWeek ?? 0)) {
      return old;
    }
    const locked = (old.sessions ?? []).filter((session) => skips.session?.(session.sessionId ?? ''));
    return locked.length > 0
      ? { ...day, sessions: [...locked, ...(day.sessions ?? [])].map((session, index) => ({ ...session, order: index + 1 })) }
      : day;
  });
  return { ...incoming, days };
}

/**
 * Puts a template into a plan. Published weeks stay as they are; the draft weeks take the template's weeks in order,
 * starting over when it runs out. With `keepLength` the plan keeps its length, so a longer template is cut short. The
 * plan's training days win when it has any.
 */
export function applyTrainingTemplate(
  doc: ClientPlanDoc,
  template: TemplateContent,
  published: ReadonlySet<number>,
  keepLength: boolean,
  skips?: LockSkips,
): ClientPlanDoc {
  const source = [...template.weeks].sort((a, b) => (a.weekNumber ?? 0) - (b.weekNumber ?? 0));
  if (source.length === 0) {
    return doc;
  }
  const preview = previewApply(doc, [...published], source.length, keepLength);
  const kept = new Set(preview.publishedWeeks);
  let slot = 0;
  const weeks = Array.from({ length: preview.resultLength }, (_, index) => {
    const weekNumber = index + 1;
    if (kept.has(weekNumber)) {
      return doc.weeks.find((week) => week.weekNumber === weekNumber) ?? copyTemplateWeek(undefined, weekNumber);
    }
    const week = copyTemplateWeek(source[slot % source.length], weekNumber);
    slot += 1;
    const current = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
    return current && skips ? keepLocked(current, week, skips) : week;
  });
  return { ...doc, weeks, trainingDays: doc.trainingDays.length > 0 ? doc.trainingDays : [...template.trainingDays] };
}
