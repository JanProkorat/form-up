import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { FileText, Info } from 'lucide-react';
import type { GetTrainingPlanResponse, OnboardingDataDto } from '@/api/generated';
import { useClientForms } from '@/components/client-forms/useClientForms';
import OutsidePlanPaywallDialog from '@/components/client-detail/OutsidePlanPaywallDialog';
import { formatWeekRange } from '@/components/client-plan-editor/clientPlanDates';
import PlanEditorFormsTab from '@/components/client-plan-editor/forms/PlanEditorFormsTab';
import { selectPlanEditorForms } from '@/components/client-plan-editor/forms/planEditorForms';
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
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { weekSessionCount } from '@/components/training/templates/editor/templateEditorModel';
import { useClientTrainingPlanEditor } from '@/hooks/useClientTrainingPlanEditor';
import { isClientOverPlanLimit } from '@/lib/subscriptionErrors';

/** The server's code for a save that lost to a newer version; its other 409s keep their own message. */
const VERSION_CONFLICT_CODE = 'PLAN_VERSION_CONFLICT';

interface Props {
  plan: GetTrainingPlanResponse;
  clientId: string;
  firstName?: string;
  lastName?: string;
  onboarding?: OnboardingDataDto;
  onReload: () => void;
}

function isBlank(doc: ClientPlanDoc): boolean {
  return doc.trainingDays.length === 0 && doc.weeks.every((week) => weekSessionCount(week) === 0);
}

/** The editor for one loaded client training plan. Mounted once per load, so edits stay local. */
export default function ClientTrainingPlanEditor({ plan, clientId, firstName, lastName, onboarding, onReload }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { initial, published, savedStartDate, bodyParts, save, saving } = useClientTrainingPlanEditor(plan, clientId);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const readOnly = isClosedTrainingPlan(plan);
  const backPath = clientTrainingBackPath(clientId);
  const clientName = [firstName, lastName].filter(Boolean).join(' ') || t('clientPlanEditor.clientFallback');
  const clientFirstName = firstName || clientName;
  const formsQuery = useClientForms(clientId);
  const hasNewForm = selectPlanEditorForms(formsQuery.data?.current).some((item) => item.isNew);
  const [startTab] = useState(() => (isBlank(initial) ? 'info' : 'library'));

  const weekGuard = useCallback(
    (before: ClientPlanDoc, after: ClientPlanDoc) =>
      changesPublishedWeek(before, after, published) ? t('clientTrainingEditor.publishedWeek') : undefined,
    [published, t],
  );
  // Locks and results come from the loaded plan, which a refetch replaces while the document stays.
  const { model, rules, locks, decorFor } = useClientPlanLocks(plan, published, clientFirstName);
  const renderWeekMeta = useCallback(
    (weekNumber: number, doc: ClientPlanDoc) => (doc.startDate ? formatWeekRange(doc.startDate, weekNumber, i18n.language) : null),
    [i18n.language],
  );

  function handleSaveError(error: unknown): boolean {
    if (!isClientOverPlanLimit(error)) {
      return false;
    }
    setPaywallOpen(true);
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
        decorate={decorFor}
        aboveGrid={({ doc }) => {
          const publishedCount = doc.weeks.filter((week) => published.has(week.weekNumber ?? 0)).length;
          return <PlanLegend published={publishedCount} draft={doc.weeks.length - publishedCount} sessions={model.hasLocks} />;
        }}
        renderWeekMeta={renderWeekMeta}
        backTo={backPath}
        onSave={save}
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
              <ClientTrainingInfoPanel
                doc={doc}
                edit={edit}
                readOnly={readOnly}
                clientFirstName={clientFirstName}
                onboarding={onboarding}
                savedStartDate={savedStartDate}
                sourceTemplateId={plan.sourceTemplateId ?? undefined}
              />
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
