import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { FileText, Info, Lock } from 'lucide-react';
import { TrainingPlanStatus, type GetTrainingPlanResponse, type OnboardingDataDto } from '@/api/generated';
import { useClientForms } from '@/components/client-forms/useClientForms';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import { formatWeekRange, planEndDate } from '@/components/client-plan-editor/clientPlanDates';
import PlanEditorFormsTab from '@/components/client-plan-editor/forms/PlanEditorFormsTab';
import { selectPlanEditorForms } from '@/components/client-plan-editor/forms/planEditorForms';
import PlanEndedBanner from '@/components/client-plan-editor/PlanEndedBanner';
import ClientAvatar from '@/components/clients/ClientAvatar';
import BlankPlanCard from '@/components/training/plan-editor/BlankPlanCard';
import { clientTrainingBackPath, isClosedTrainingPlan, type ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import ClientTrainingInfoPanel from '@/components/training/plan-editor/ClientTrainingInfoPanel';
import { CLIENT_EDITOR_TEXTS } from '@/components/training/plan-editor/planEditorHost';
import { PlanLegend } from '@/components/training/plan-editor/PlanMarks';
import { useClientPlanLocks } from '@/components/training/plan-editor/useClientPlanLocks';
import TrainingPlanEditorShell, { type PlanEditorContext } from '@/components/training/plan-editor/TrainingPlanEditorShell';
import { trainingCriteria } from '@/components/training/plan-editor/trainingTemplateMatching';
import TrainingTemplatesTab from '@/components/training/plan-editor/TrainingTemplatesTab';
import { useRefusedSave } from '@/components/training/plan-editor/useRefusedSave';
import { useTrainingPlanActions } from '@/components/training/plan-editor/useTrainingPlanActions';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { weekSessionCount } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { useClientTrainingPlanEditor } from '@/hooks/useClientTrainingPlanEditor';
import { getErrorCode, getProblemBody } from '@/lib/api-errors';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';
import { useToastStore } from '@/stores/toast';

/** The server's code for a save that lost to a newer version; its other 409s keep their own message. */
const VERSION_CONFLICT_CODE = 'PLAN_VERSION_CONFLICT';
/** A save refused because it changes something the client has started, finished or whose day has passed. */
const SESSIONS_LOCKED_CODE = 'TRAINING_SESSIONS_LOCKED';

interface Props {
  plan: GetTrainingPlanResponse;
  clientId: string;
  firstName?: string;
  lastName?: string;
  onboarding?: OnboardingDataDto;
  /** The client is over the coach's subscription plan: the plan can be looked at, not changed. */
  isOutsidePlan: boolean;
  onReload: () => void;
}

function isBlank(doc: ClientPlanDoc): boolean {
  return doc.trainingDays.length === 0 && doc.weeks.every((week) => weekSessionCount(week) === 0);
}

/** The editor for one loaded client training plan. Mounted once per load, so edits stay local. */
export default function ClientTrainingPlanEditor({ plan, clientId, firstName, lastName, onboarding, isOutsidePlan, onReload }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { initial, published, savedStartDate, bodyParts, save, saving, actions } = useClientTrainingPlanEditor(plan, clientId);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const openPaywall = useCallback(() => setPaywallOpen(true), []);
  const readOnly = isClosedTrainingPlan(plan);
  const outsidePlan = isOutsidePlan && !readOnly;
  const backPath = clientTrainingBackPath(clientId);
  const clientName = [firstName, lastName].filter(Boolean).join(' ') || t('clientPlanEditor.clientFallback');
  const clientFirstName = firstName || clientName;
  const formsQuery = useClientForms(clientId);
  const hasNewForm = selectPlanEditorForms(formsQuery.data?.current).some((item) => item.isNew);
  const [startTab] = useState(() => (isBlank(initial) || isClosedTrainingPlan(plan) ? 'info' : 'library'));

  const weekGuard = useCallback(
    (before: ClientPlanDoc, after: ClientPlanDoc) =>
      changesPublishedWeek(before, after, published) ? t('clientTrainingEditor.publishedWeek') : undefined,
    [published, t],
  );
  // Locks and results come from the loaded plan, which a refetch replaces while the document stays.
  const { model, rules, locks, decorFor } = useClientPlanLocks(plan, published, clientFirstName);
  const refused = useRefusedSave(plan, model, clientFirstName, !readOnly);
  const planActions = useTrainingPlanActions({
    plan,
    model,
    published,
    actions,
    clientFirstName,
    backPath,
    outsidePlan,
    onPaywall: openPaywall,
  });
  const renderWeekMeta = useCallback(
    (weekNumber: number, doc: ClientPlanDoc) => (doc.startDate ? formatWeekRange(doc.startDate, weekNumber, i18n.language) : null),
    [i18n.language],
  );

  function decorate(doc: ClientPlanDoc, replace: (next: ClientPlanDoc) => void) {
    const base = decorFor(doc);
    const marks = refused.marks(doc, replace);
    return {
      ...base,
      session: (sessionId: string) => ({ ...base.session(sessionId), conflict: marks.session(sessionId) }),
      dayConflict: marks.day,
      dayBanner: (weekNumber: number, dayOfWeek: number) => (
        <>
          {!readOnly && base.dayBanner(weekNumber, dayOfWeek)}
          {marks.alerts(weekNumber, dayOfWeek)}
        </>
      ),
    };
  }

  async function saveAndClear(doc: ClientPlanDoc) {
    const saved = await save(doc);
    refused.clear();
    return saved;
  }

  function handleSaveError(error: unknown): boolean {
    if (getErrorCode(error) === SESSIONS_LOCKED_CODE) {
      refused.refuse(getProblemBody(error)?.sessions);
      useToastStore.getState().addToast(t('clientTrainingEditor.refused.toast'), 'error');
      actions.reload();
      return true;
    }
    if (!isClientOverPlanLimit(error)) {
      return false;
    }
    openPaywall();
    return true;
  }

  function templatesTab({ doc, edit }: PlanEditorContext<ClientPlanDoc>) {
    return [
      {
        id: 'templates',
        label: t('clientPlanEditor.templates.tab'),
        content: (
          <TrainingTemplatesTab
            doc={doc}
            edit={edit}
            published={published}
            skips={rules.skips}
            onboarding={onboarding}
            clientFirstName={clientFirstName}
          />
        ),
      },
    ];
  }

  const ended = plan.status === TrainingPlanStatus.Active && model.today !== undefined;

  return (
    <>
      <TrainingPlanEditorShell
        initialDoc={initial}
        readOnly={readOnly}
        planFields="keep"
        texts={CLIENT_EDITOR_TEXTS}
        weekGuard={weekGuard}
        locks={locks}
        lockRules={rules}
        decorate={decorate}
        frozen={outsidePlan ? openPaywall : undefined}
        secondarySave
        weekTools={{ isDraft: (weekNumber) => !published.has(weekNumber), clientFirstName }}
        renderWeekAction={planActions.weekAction}
        headerActions={(context) => (readOnly ? null : planActions.headerActions(context))}
        readOnlyStatus={
          <span className="flex shrink-0 items-center gap-1.5 text-body text-muted-foreground">
            <Lock className="size-4" aria-hidden="true" />
            {t('clientTrainingEditor.closed.status')}
          </span>
        }
        readOnlyNotice={
          <div role="note" data-testid="plan-closed" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{t('clientTrainingEditor.closed.notice', { name: clientFirstName })}</span>
            {/* The plan's duplicate and save-as-template buttons go here. */}
          </div>
        }
        aboveGrid={({ doc, readOnly: closed }) => {
          const publishedCount = doc.weeks.filter((week) => published.has(week.weekNumber ?? 0)).length;
          const over = ended && doc.startDate !== undefined && planEndDate(doc.startDate.slice(0, 10), doc.weeks.length) < (model.today ?? '');
          return (
            <>
              {!closed && over && <PlanEndedBanner neutral disabled={planActions.busy} onFinish={planActions.askToFinish} />}
              <PlanLegend published={publishedCount} draft={doc.weeks.length - publishedCount} sessions={model.hasLocks} />
            </>
          );
        }}
        renderWeekMeta={renderWeekMeta}
        backTo={backPath}
        onSave={saveAndClear}
        saving={saving}
        versionConflictCode={VERSION_CONFLICT_CODE}
        handleSaveError={handleSaveError}
        onReload={onReload}
        bodyParts={bodyParts}
        initialSideTab={startTab}
        headerLeading={
          <>
            <ClientAvatar firstName={firstName} lastName={lastName} className="size-7.5" />
            <button
              type="button"
              onClick={() => navigate(backPath)}
              className="shrink-0 rounded-xs text-copy text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {clientName}
            </button>
            <span className="text-copy text-muted-foreground" aria-hidden="true">
              /
            </span>
          </>
        }
        libraryExtraTabs={templatesTab}
        sideTabs={({ doc, edit }, library) => [
          {
            id: 'info',
            label: t('clientPlanEditor.info.tab'),
            icon: Info,
            content: (
              <>
                {outsidePlan && (
                  <div className="mb-3 flex flex-col items-start gap-2 rounded-xl border border-line bg-muted p-3 text-body text-foreground">
                    <Lock className="size-4" aria-hidden="true" />
                    <p className="font-semibold text-ink">{t('clientTrainingEditor.outsidePlan.title', { name: clientFirstName })}</p>
                    <p>{t('clientTrainingEditor.outsidePlan.body')}</p>
                    <Button type="button" size="sm" onClick={openPaywall}>
                      {t('clientTrainingEditor.outsidePlan.action')}
                    </Button>
                  </div>
                )}
                <ClientTrainingInfoPanel
                  doc={doc}
                  edit={edit}
                  readOnly={readOnly}
                  clientFirstName={clientFirstName}
                  onboarding={onboarding}
                  savedStartDate={savedStartDate}
                  sourceTemplateId={plan.sourceTemplateId ?? undefined}
                  dateCompleted={readOnly ? (plan.dateCompleted ?? undefined) : undefined}
                />
              </>
            ),
          },
          ...(library ? [library] : []),
          {
            id: 'forms',
            label: t('clientForms.tab'),
            icon: FileText,
            indicator: hasNewForm ? { label: t('clientForms.newAnswer') } : undefined,
            content: (
              <PlanEditorFormsTab clientId={clientId} clientFirstName={clientFirstName} onboarding={onboarding} forms={formsQuery} />
            ),
          },
        ]}
        belowGrid={({ doc, edit, browse }) =>
          !readOnly && isBlank(doc) ? (
            <BlankPlanCard
              clientFirstName={clientFirstName}
              wantedDays={trainingCriteria(onboarding).daysPerWeek}
              onDone={(days) => edit((current) => ({ ...current, trainingDays: days }))}
              onUseTemplate={() => browse('templates')}
            />
          ) : null
        }
      />
      <OutsidePlanPaywallDialog open={paywallOpen} onOpenChange={setPaywallOpen} firstName={clientFirstName} />
    </>
  );
}
