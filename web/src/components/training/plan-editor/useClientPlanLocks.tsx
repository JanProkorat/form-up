/** Turns the loaded plan's locks and results into what the shared editor takes: rules, read-only places and marks. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import type { GetTrainingPlanResponse } from '@/api/generated';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import { LockedSessionPanel, LockedSessionPopup } from '@/components/training/plan-editor/LockedSession';
import type { DayMark, PlanDecorations, PlanLocks } from '@/components/training/plan-editor/planEditorHost';
import { sessionResult } from '@/components/training/plan-editor/sessionResults';
import { breaksLocks, buildLockModel, changesFrozenWeek, pinLocked } from '@/components/training/plan-editor/trainingLocks';
import { dayOf, locateSession, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import type { LockRules } from '@/components/training/templates/editor/usePlanEditorState';

const WORST: DayMark[] = ['missed', 'partly', 'done'];

export function useClientPlanLocks(plan: GetTrainingPlanResponse, published: ReadonlySet<number>, clientFirstName: string) {
  const { t, i18n } = useTranslation();
  const model = useMemo(() => buildLockModel(plan), [plan]);
  const planId = plan.planId ?? '';

  const rules = useMemo<LockRules<ClientPlanDoc>>(
    () => ({
      check: (before, after) =>
        changesFrozenWeek(model, before, after) || breaksLocks(model, before, after) ? t('clientTrainingEditor.locks.blocked') : undefined,
      history: (current, target) => (changesFrozenWeek(model, current, target) ? t('clientTrainingEditor.locks.undoBlocked') : undefined),
      pin: (current, target) => pinLocked(model, current, target),
      skips: { day: model.isPast, session: model.isLockedSession },
    }),
    [model, t],
  );
  const locks = useMemo<PlanLocks>(() => ({ day: model.isPast, session: model.isLockedSession }), [model]);

  /** Marks follow the document, so a session is read where it is now. */
  function decorFor(doc: WeeksDoc): PlanDecorations {
    const found = (sessionId: string) => locateSession(doc, sessionId);
    const dayName = (dayOfWeek: number) => t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);
    const dateLabel = (weekNumber: number, dayOfWeek: number) => {
      const date = model.date(weekNumber, dayOfWeek);
      return date
        ? new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
        : dayName(dayOfWeek);
    };
    const statusLabel = (sessionId: string): string | undefined => {
      const where = found(sessionId);
      const { status, execution } = model.session(sessionId);
      if (!status || !where) {
        return undefined;
      }
      if (status !== 'partly') {
        return t(`clientTrainingEditor.status.${status}`);
      }
      const result = sessionResult(where.session, execution);
      return t('clientTrainingEditor.status.partlyCount', { done: result.done, total: result.total });
    };

    return {
      session: (sessionId) => {
        const facts = model.session(sessionId);
        return { locked: facts.locked, status: facts.status, label: statusLabel(sessionId) };
      },
      week: (weekNumber) => ({
        published: published.has(weekNumber),
        label: t(published.has(weekNumber) ? 'clientTrainingEditor.week.published' : 'clientTrainingEditor.week.draft'),
        currentLabel: model.currentWeek === weekNumber ? t('clientTrainingEditor.week.current') : undefined,
      }),
      today: (weekNumber, dayOfWeek) => (model.isToday(weekNumber, dayOfWeek) ? t('clientTrainingEditor.today') : undefined),
      day: (weekNumber, dayOfWeek) => {
        const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
        const statuses = ((week && dayOf(week, dayOfWeek)?.sessions) || []).map((session) => model.session(session.sessionId ?? '').status);
        const status = WORST.find((candidate) => statuses.includes(candidate));
        return status && { status, label: t(`clientTrainingEditor.status.${status}`) };
      },
      popup: (sessionId, close, openDay) => {
        const where = found(sessionId);
        const facts = model.session(sessionId);
        if (!where || !facts.locked) {
          return undefined;
        }
        return (
          <LockedSessionPopup
            planId={planId}
            session={where.session}
            facts={facts}
            clientFirstName={clientFirstName}
            dateLabel={dateLabel(where.weekNumber, where.dayOfWeek)}
            dayName={dayName(where.dayOfWeek)}
            onClose={close}
            onOpenDay={openDay}
          />
        );
      },
      panel: (sessionId) => {
        const where = found(sessionId);
        const facts = model.session(sessionId);
        return where && facts.locked ? (
          <LockedSessionPanel planId={planId} session={where.session} facts={facts} clientFirstName={clientFirstName} />
        ) : undefined;
      },
      dayResults: (weekNumber, dayOfWeek) => {
        const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
        const sessions = (week && dayOf(week, dayOfWeek)?.sessions) || [];
        const executions = sessions.map((session) => model.session(session.sessionId ?? '').execution);
        if (executions.every((execution) => execution === undefined)) {
          return undefined;
        }
        const results = sessions.map((session, index) => sessionResult(session, executions[index]));
        const minutes = executions.flatMap((execution) => (execution?.durationMinutes != null ? [execution.durationMinutes] : []));
        return {
          minutes: minutes.length > 0 ? minutes.reduce((total, value) => total + value, 0) : undefined,
          exercises: t('clientTrainingEditor.results.exercisesDone', {
            done: results.reduce((total, result) => total + result.done, 0),
            count: results.reduce((total, result) => total + result.total, 0),
          }),
        };
      },
      dayBanner: (weekNumber, dayOfWeek) =>
        model.isPast(weekNumber, dayOfWeek) && (
          <p role="note" className="flex items-center gap-2 rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            {t('clientTrainingEditor.locks.pastDay', { date: dateLabel(weekNumber, dayOfWeek), name: clientFirstName })}
          </p>
        ),
    };
  }

  return { model, rules, locks, decorFor };
}
