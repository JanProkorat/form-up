import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutTemplate } from 'lucide-react';
import type { OnboardingDataDto } from '@/api/generated';
import { formatCalendarDate, planEndDate, planPositionOfDate, startHasArrived, toIso } from '@/components/client-plan-editor/clientPlanDates';
import StartDatePicker from '@/components/client-plan-editor/StartDatePicker';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import ClientTrainingAboutCard from '@/components/training/plan-editor/ClientTrainingAboutCard';
import TrainingDayPicker from '@/components/training/plan-editor/TrainingDayPicker';
import { trainingCriteria } from '@/components/training/plan-editor/trainingTemplateMatching';
import { toggleTrainingDay } from '@/components/training/templates/editor/templateEditorModel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTrainingTemplate } from '@/hooks/useTrainingTemplatesQueries';
import { cn } from '@/lib/utils';

const MAX_NAME_LENGTH = 200;
const SECTION_LABEL = 'text-label font-semibold tracking-label text-ink-2 uppercase';

interface Props {
  doc: ClientPlanDoc;
  edit: (update: (doc: ClientPlanDoc) => ClientPlanDoc, coalesceKey?: string) => void;
  readOnly: boolean;
  clientFirstName: string;
  onboarding?: OnboardingDataDto;
  /** The start date as last saved; the server locks it once it has arrived. */
  savedStartDate: string | undefined;
  sourceTemplateId: string | undefined;
  /** When the plan was closed, as the server stamped it. */
  dateCompleted: string | undefined;
}

/** The "Plan info" tab: name, the client's answers, dates, training days and the template the plan came from. */
export default function ClientTrainingInfoPanel({
  doc,
  edit,
  readOnly,
  clientFirstName,
  onboarding,
  savedStartDate,
  sourceTemplateId,
  dateCompleted,
}: Props) {
  const { t, i18n } = useTranslation();
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const daysId = `${baseId}-days`;
  const nameInvalid = doc.name.trim() === '';
  const startDate = doc.startDate?.slice(0, 10);
  const startLocked = startHasArrived(savedStartDate?.slice(0, 10));
  const weekCount = doc.weeks.length;
  const wantedDays = trainingCriteria(onboarding).daysPerWeek;
  // A removed or hidden template just leaves the footer out.
  const templateName = useTrainingTemplate(sourceTemplateId).data?.name;

  /** "Finished on …", with how far the plan got when its start is known. */
  function finishedLine(): string | undefined {
    if (!dateCompleted) {
      return undefined;
    }
    const day = toIso(new Date(dateCompleted));
    const date = formatCalendarDate(day, i18n.language);
    const position = startDate && weekCount > 0 ? planPositionOfDate(startDate, day) : null;
    if (!startDate || !position) {
      return t('clientTrainingEditor.info.finished', { date });
    }
    return day >= planEndDate(startDate, weekCount)
      ? t('clientTrainingEditor.info.finishedAll', { date, count: weekCount })
      : t('clientTrainingEditor.info.finishedEarly', { date, week: position.weekIndex + 1, weeks: weekCount });
  }
  const finished = finishedLine();

  return (
    <div data-testid="client-training-info" className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3 pb-4.5">
        <div className="flex flex-col gap-1">
          <Label htmlFor={nameId}>
            {t('clientPlanEditor.info.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id={nameId}
            value={doc.name}
            maxLength={MAX_NAME_LENGTH}
            disabled={readOnly}
            aria-invalid={nameInvalid}
            onChange={(event) => {
              const name = event.target.value;
              edit((current) => ({ ...current, name }), 'info-name');
            }}
            className="h-10"
          />
          {nameInvalid && (
            <p role="alert" className="text-meta text-destructive">
              {t('planEditor.info.nameRequired')}
            </p>
          )}
        </div>

        <ClientTrainingAboutCard clientFirstName={clientFirstName} onboarding={onboarding} />

        <div className="flex flex-col gap-2">
          <span className={SECTION_LABEL}>{t('clientPlanEditor.info.dates')}</span>
          <div className="grid grid-cols-[3fr_2fr] gap-x-3">
            <div className="flex min-w-0 flex-col gap-1">
              <Label htmlFor={`${baseId}-start`}>{t('clientPlanEditor.info.starts')}</Label>
              <StartDatePicker
                id={`${baseId}-start`}
                value={startDate}
                disabled={readOnly || startLocked}
                disabledTitle={startLocked ? t('apiErrors.START_DATE_LOCKED') : undefined}
                selectedClassName="bg-training-soft font-semibold text-training-ink"
                onChange={(value) => edit((current) => ({ ...current, startDate: value }))}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-body font-medium text-ink">{t('clientPlanEditor.info.ends')}</span>
              <div
                data-testid="plan-end-date"
                className={cn(
                  'flex h-10 items-center truncate rounded-field border border-input bg-background px-2.5 text-body font-semibold text-foreground',
                  readOnly && 'opacity-60',
                )}
              >
                {startDate && weekCount > 0 ? formatCalendarDate(planEndDate(startDate, weekCount), i18n.language) : '—'}
              </div>
            </div>
          </div>
          {!readOnly && <p className="text-meta text-muted-foreground">{t('clientTrainingEditor.info.datesHint', { count: weekCount })}</p>}
          {startLocked && !readOnly && <p className="text-meta text-muted-foreground">{t('apiErrors.START_DATE_LOCKED')}</p>}
          {finished && <p className="text-meta text-muted-foreground">{finished}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <span id={daysId} className={SECTION_LABEL}>
            {t('clientTrainingEditor.info.trainingDays')}
          </span>
          <TrainingDayPicker
            labelledBy={daysId}
            selected={doc.trainingDays}
            disabled={readOnly}
            variant="tiles"
            onToggle={(day) => edit((current) => toggleTrainingDay(current, day))}
          />
          <p className="text-meta text-muted-foreground">
            {t('clientTrainingEditor.info.restHint')}
            {wantedDays !== undefined && ` ${t('clientTrainingEditor.blank.wants', { name: clientFirstName, count: wantedDays })}`}
          </p>
        </div>
      </div>

      {templateName && (
        <p data-testid="plan-source-template" className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-2.5 text-body text-muted-foreground">
          <LayoutTemplate className="size-4 shrink-0" aria-hidden="true" />
          {t('clientPlanEditor.info.startedFromTemplate', { name: templateName })}
        </p>
      )}
    </div>
  );
}
