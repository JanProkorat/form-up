/** Publishing and the plan's own actions, each run only after unsaved edits are saved. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { TrainingPlanStatus, type GetTrainingPlanResponse } from '@/api/generated';
import { formatWeekRange } from '@/components/client-plan-editor/clientPlanDates';
import PlanActionsMenu, { DeletePlanDialog, FinishPlanDialog, UnpublishWeekDialog } from '@/components/client-plan-editor/PlanActionsMenu';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import type { PlanEditorContext } from '@/components/training/plan-editor/TrainingPlanEditorShell';
import type { TrainingLockModel } from '@/components/training/plan-editor/trainingLocks';
import WeekPublishControl, { type PublishBlocker } from '@/components/training/plan-editor/WeekPublishControl';
import { DAYS_IN_WEEK, dayOf, weekSessionCount } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { TrainingPlanActions } from '@/hooks/useClientTrainingPlanEditor';
import { getErrorCode, getErrorStatus, showApiError, showSuccess } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

type Context = PlanEditorContext<ClientPlanDoc>;

type Dialog = { kind: 'finish' } | { kind: 'delete' } | { kind: 'unpublish'; week: number };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Why a draft week cannot be published. The server compares its Monday with today in UTC. */
function publishBlocker(doc: ClientPlanDoc, weekNumber: number): PublishBlocker | undefined {
  if (!doc.startDate) {
    return 'noStartDate';
  }
  const monday = Date.parse(`${doc.startDate.slice(0, 10)}T00:00:00Z`) + (weekNumber - 1) * DAYS_IN_WEEK * DAY_MS;
  if (monday < Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)) {
    return 'passed';
  }
  const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  return week && weekSessionCount(week) > 0 ? undefined : 'noSessions';
}

interface Options {
  plan: GetTrainingPlanResponse;
  model: TrainingLockModel;
  published: ReadonlySet<number>;
  actions: TrainingPlanActions;
  clientFirstName: string;
  backPath: string;
  outsidePlan: boolean;
  onPaywall: () => void;
}

export function useTrainingPlanActions({ plan, model, published, actions, clientFirstName, backPath, outsidePlan, onPaywall }: Options) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>();
  const [busy, setBusy] = useState(false);
  const active = plan.status === TrainingPlanStatus.Active;

  const draftWeeks = (doc: ClientPlanDoc) => doc.weeks.map((week) => week.weekNumber ?? 0).filter((week) => !published.has(week));
  /** Weeks holding a session the client has started or finished. */
  const trained = new Set(
    model.stored.weeks
      .filter((week) =>
        (week.days ?? []).some((day) =>
          (day.sessions ?? []).some((session) => ['Started', 'Finished'].includes(model.session(session.sessionId ?? '').reason ?? '')),
        ),
      )
      .map((week) => week.weekNumber ?? 0),
  );
  const startedByNow = (weekNumber: number) => {
    const monday = model.date(weekNumber, 1);
    return monday !== undefined && model.today !== undefined && monday <= model.today;
  };
  const unpublishable = active ? [...published].filter((week) => !startedByNow(week) && !trained.has(week)).sort((a, b) => a - b) : [];
  const canDelete = trained.size === 0 && ![...published].some(startedByNow);

  /** Runs `action` once the edits are saved; a failed save sends nothing. */
  async function afterSaving(context: Context, action: () => Promise<void>, fallbackKey: string) {
    setBusy(true);
    try {
      if (!(await context.flush())) {
        return;
      }
      await action();
    } catch (error) {
      fail(context, error, fallbackKey);
    } finally {
      setBusy(false);
      setDialog(undefined);
    }
  }

  function fail(context: Context, error: unknown, fallbackKey: string) {
    if (isClientOverPlanLimit(error)) {
      onPaywall();
      return;
    }
    if (getErrorCode(error) === 'PLAN_VERSION_CONFLICT') {
      context.reportConflict();
      return;
    }
    // A refusal with a status means the plan is not what the page shows any more.
    if (getErrorStatus(error) !== null || getErrorCode(error) !== null) {
      actions.reload();
    }
    showApiError(error, fallbackKey);
  }

  function publish(context: Context, week: number) {
    if (outsidePlan) {
      onPaywall();
      return;
    }
    void afterSaving(
      context,
      async () => {
        if (!(await actions.publish(week))) {
          context.reportConflict();
        }
        showSuccess('clientTrainingEditor.publish.success', { week });
      },
      'clientTrainingEditor.publish.failed',
    );
  }

  const unpublish = (context: Context, week: number) =>
    afterSaving(
      context,
      async () => {
        if (!(await actions.unpublish(week))) {
          context.reportConflict();
        }
        showSuccess('clientPlanEditor.unpublish.success', { week });
      },
      'clientPlanEditor.unpublish.error',
    );

  function leave(context: Context) {
    context.leaveWithoutPrompt(() => navigate(backPath));
    actions.forget();
  }

  const finish = (context: Context) =>
    afterSaving(
      context,
      async () => {
        await actions.complete();
        leave(context);
      },
      'clientPlanEditor.finish.error',
    );

  /** Deleting drops the edits with the plan, so nothing is saved first. */
  async function remove(context: Context) {
    setBusy(true);
    try {
      await actions.remove();
      leave(context);
    } catch (error) {
      fail(context, error, 'clientPlanEditor.delete.error');
    } finally {
      setBusy(false);
      setDialog(undefined);
    }
  }

  /** What finishing now would take away from the client this week, if anything. */
  function finishWarning(doc: ClientPlanDoc): string | undefined {
    const current = model.currentWeek;
    const week = model.stored.weeks.find((candidate) => candidate.weekNumber === current);
    if (current === undefined || !week || !published.has(current)) {
      return undefined;
    }
    const left = Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1)
      .filter((day) => !model.isPast(current, day))
      .flatMap((day) => dayOf(week, day)?.sessions ?? [])
      .filter((session) => model.session(session.sessionId ?? '').reason !== 'Finished').length;
    return left > 0
      ? t('clientTrainingEditor.finishWarning', { count: left, week: current, weeks: doc.weeks.length, name: clientFirstName })
      : undefined;
  }

  function headerActions(context: Context) {
    const { doc } = context;
    const drafts = draftWeeks(doc);
    const nextMonday = model.today && new Date(mondayOf(model.today) + DAYS_IN_WEEK * DAY_MS).toISOString().slice(0, 10);
    const trigger = (
      <Button type="button" className="h-7.5 shrink-0 px-3" disabled={!outsidePlan && (busy || drafts.length === 0)} onClick={outsidePlan ? onPaywall : undefined}>
        {outsidePlan ? <Lock aria-hidden="true" /> : <Check aria-hidden="true" />}
        {t('clientTrainingEditor.publish.button')}
        {!outsidePlan && <ChevronDown aria-hidden="true" />}
      </Button>
    );
    return (
      <>
        {outsidePlan ? (
          trigger
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel>{t('clientTrainingEditor.publish.menuTitle', { name: clientFirstName })}</DropdownMenuLabel>
              {drafts.map((week) => {
                const blocker = publishBlocker(doc, week);
                return (
                  <DropdownMenuItem key={week} disabled={Boolean(blocker)} onSelect={() => publish(context, week)}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-bold">{t('trainingTemplates.editor.program.week', { number: week })}</span>
                      {doc.startDate && (
                        <span className="text-meta text-muted-foreground">
                          {formatWeekRange(doc.startDate, week, i18n.language, { omitYears: true })}
                        </span>
                      )}
                      {blocker && <span className="text-meta text-muted-foreground">{t(`clientTrainingEditor.publish.blocked.${blocker}`)}</span>}
                    </span>
                    {nextMonday && model.date(week, 1) === nextMonday && (
                      <span className="shrink-0 rounded-full bg-muted px-2 text-meta font-semibold text-ink">{t('clientTrainingEditor.publish.nextWeek')}</span>
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <PlanActionsMenu
          withIcons
          canFinish={active}
          canDelete={canDelete}
          unpublishWeeks={unpublishable}
          disabled={busy}
          onFinish={() => setDialog({ kind: 'finish' })}
          onDelete={() => setDialog({ kind: 'delete' })}
          onUnpublish={() => undefined}
          onUnpublishWeek={(week) => setDialog({ kind: 'unpublish', week })}
        />
        <FinishPlanDialog
          open={dialog?.kind === 'finish'}
          busy={busy}
          warning={dialog?.kind === 'finish' ? finishWarning(doc) : undefined}
          onConfirm={() => void finish(context)}
          onCancel={() => setDialog(undefined)}
        />
        <DeletePlanDialog open={dialog?.kind === 'delete'} busy={busy} onConfirm={() => void remove(context)} onCancel={() => setDialog(undefined)} />
        {dialog?.kind === 'unpublish' && (
          <UnpublishWeekDialog
            open
            busy={busy}
            week={dialog.week}
            body={t('clientTrainingEditor.unpublishBody', { name: clientFirstName })}
            onConfirm={() => void unpublish(context, dialog.week)}
            onCancel={() => setDialog(undefined)}
          />
        )}
      </>
    );
  }

  function weekAction(weekNumber: number, context: Context) {
    const isPublished = published.has(weekNumber);
    return (
      <WeekPublishControl
        weekNumber={weekNumber}
        published={isPublished}
        onUnpublish={!context.readOnly && unpublishable.includes(weekNumber) ? () => setDialog({ kind: 'unpublish', week: weekNumber }) : undefined}
        onPublish={context.readOnly ? undefined : () => publish(context, weekNumber)}
        blocker={context.readOnly || isPublished || outsidePlan ? undefined : publishBlocker(context.doc, weekNumber)}
        locked={outsidePlan}
        busy={busy}
      />
    );
  }

  return { headerActions, weekAction, askToFinish: () => setDialog({ kind: 'finish' }), busy };
}

function mondayOf(iso: string): number {
  const date = Date.parse(`${iso}T00:00:00Z`);
  return date - ((new Date(date).getUTCDay() + 6) % DAYS_IN_WEEK) * DAY_MS;
}
