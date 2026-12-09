import { useTranslation } from 'react-i18next';
import { Check, Globe, Lock, User } from 'lucide-react';
import { ExerciseDifficulty, LibraryVisibility, type MuscleGroup } from '@/api/generated';
import GoalDot from '@/components/plan-templates/GoalDot';
import { TRAINING_GOAL_ORDER } from '@/components/plan-templates/plan-template-tree';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import {
  DAYS_IN_WEEK,
  infoWeek,
  toggleTrainingDay,
  weekAverageMinutes,
  weekBodyParts,
  weekDayCount,
  weekLoad,
  weekSessionCount,
  type TemplateDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import { PICKER_PILL_CLASS } from '@/components/training/workouts/WorkoutVisibilityControl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const NAME_MAX = 200;
const DESCRIPTION_MAX = 2000;
const WEEKDAYS = Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1);
const ACTIVE_PILL = 'border-ink bg-ink text-primary-foreground';
const SECTION_LABEL = 'text-meta font-semibold uppercase tracking-wide text-muted-foreground';
const DAY_TILE_CLASS =
  'flex size-10 cursor-pointer items-center justify-center rounded-lg border text-copy font-semibold transition-colors disabled:cursor-default';
const IDLE_PILL = 'border-line bg-background text-ink hover:bg-muted disabled:opacity-60 disabled:hover:bg-background';

interface Props {
  doc: TemplateDoc;
  edit: (update: (doc: TemplateDoc) => TemplateDoc, coalesceKey?: string) => void;
  readOnly: boolean;
  /** The selected session picks the week the load card describes. */
  selectedSessionId: string | null;
  /** Server-side facts shown read-only; they are not part of the undoable document. */
  usedByClientCount: number;
  bodyParts: Record<string, MuscleGroup[]> | undefined;
  visibility: LibraryVisibility | undefined;
}

/** The "Template info" tab: name, description, goal, level, training days, the week's load and where the template is used. */
export default function TemplateInfoPanel({ doc, edit, readOnly, selectedSessionId, usedByClientCount, bodyParts, visibility }: Props) {
  const { t } = useTranslation();
  const week = infoWeek(doc, selectedSessionId);
  const average = week ? weekAverageMinutes(week) : undefined;
  const muscles = week ? weekBodyParts(week, bodyParts) : [];
  const isPublic = visibility === LibraryVisibility.Public;
  const VisibilityIcon = isPublic ? Globe : Lock;

  return (
    <div data-testid="template-info" className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4 pt-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="template-info-name">
          {t('trainingTemplates.editor.info.name')} <span className="text-destructive">*</span>
        </Label>
        <Input
          id="template-info-name"
          value={doc.name}
          maxLength={NAME_MAX}
          disabled={readOnly}
          required
          aria-invalid={doc.name.trim() === ''}
          onChange={(event) => {
            const value = event.target.value;
            edit((current) => ({ ...current, name: value }), 'info-name');
          }}
          className="h-10 text-copy"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="template-info-description">{t('trainingTemplates.editor.info.description')}</Label>
        <Textarea
          id="template-info-description"
          value={doc.description}
          maxLength={DESCRIPTION_MAX}
          disabled={readOnly}
          rows={3}
          onChange={(event) => {
            const value = event.target.value;
            edit((current) => ({ ...current, description: value }), 'info-description');
          }}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span id="template-info-goal-label" className={SECTION_LABEL}>
          {t('trainingTemplates.editor.info.goal')}
        </span>
        <div role="radiogroup" aria-labelledby="template-info-goal-label" className="flex flex-wrap gap-2">
          {TRAINING_GOAL_ORDER.map((value) => {
            const active = doc.goal === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={readOnly}
                onClick={() => edit((current) => (current.goal === value ? current : { ...current, goal: value }))}
                className={cn(PICKER_PILL_CLASS, active ? ACTIVE_PILL : IDLE_PILL)}
              >
                <GoalDot goal={value} />
                {t(`trainingTemplates.goals.goal_${value}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span id="template-info-level-label" className={SECTION_LABEL}>
          {t('trainingTemplates.editor.info.level')}
        </span>
        <div role="radiogroup" aria-labelledby="template-info-level-label" className="flex flex-wrap gap-2">
          {Object.values(ExerciseDifficulty).map((option) => {
            const active = doc.difficulty === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={readOnly}
                onClick={() => edit((current) => (current.difficulty === option ? current : { ...current, difficulty: option }))}
                className={cn(PICKER_PILL_CLASS, active ? ACTIVE_PILL : IDLE_PILL)}
              >
                {active && <Check className="size-3.5" aria-hidden="true" />}
                {t(`enums.difficulty.${option}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span id="template-info-days-label" className={SECTION_LABEL}>
          {t('trainingTemplates.editor.info.trainingDays')}
        </span>
        <div role="group" aria-labelledby="template-info-days-label" className="flex gap-1.5">
          {WEEKDAYS.map((day) => {
            const active = doc.trainingDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                aria-label={t(`trainingTemplates.editor.days.${day}`)}
                disabled={readOnly}
                onClick={() => edit((current) => toggleTrainingDay(current, day))}
                className={cn(DAY_TILE_CLASS, active ? ACTIVE_PILL : IDLE_PILL)}
              >
                {t(`trainingTemplates.editor.info.dayLetters.${day}`)}
              </button>
            );
          })}
        </div>
        <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.info.trainingDaysHint')}</p>
      </div>

      {week && (
        <section aria-labelledby="template-info-load-title" data-testid="template-info-load" className="flex flex-col gap-3 rounded-xl border border-line bg-background p-3.5 shadow-panel">
          <h3 id="template-info-load-title" className={SECTION_LABEL}>
            {t('trainingTemplates.editor.info.loadTitle', { week: week.weekNumber })}
          </h3>
          <div className="flex items-baseline gap-1.5">
            <span className="text-stat font-semibold text-training">{weekLoad(week).toLocaleString()}</span>
            <span className="text-body text-muted-foreground">{t('trainingTemplates.editor.info.minutesPerWeek')}</span>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-body">
            <div>
              <dt className="text-meta text-muted-foreground">{t('trainingTemplates.editor.info.sessions')}</dt>
              <dd className="font-semibold text-ink">{weekSessionCount(week)}</dd>
            </div>
            <div>
              <dt className="text-meta text-muted-foreground">{t('trainingTemplates.editor.info.days')}</dt>
              <dd className="font-semibold text-ink">{weekDayCount(week)}</dd>
            </div>
            <div>
              <dt className="text-meta text-muted-foreground">{t('trainingTemplates.editor.info.average')}</dt>
              <dd className="font-semibold text-ink">{average === undefined ? '—' : t('trainingTemplates.editor.info.averageValue', { count: average })}</dd>
            </div>
          </dl>
          {muscles.length > 0 && (
            <ul aria-label={t('trainingTemplates.editor.info.bodyParts')} className="flex flex-wrap gap-1.5">
              {muscles.map((muscle) => (
                <li key={muscle}>
                  <MuscleChip muscle={muscle} main />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-body text-muted-foreground">
        <p data-testid="template-info-usage" className="flex items-center gap-1.5">
          <User className="size-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-bold text-ink">{usedByClientCount}</strong>
            {` ${t('trainingTemplates.editor.info.clientsLabel', { count: usedByClientCount })}`}
          </span>
        </p>
        <p data-testid="template-info-visibility" className="flex items-center gap-1.5">
          <VisibilityIcon className="size-4 shrink-0" aria-hidden="true" />
          {isPublic ? t('trainingTemplates.editor.info.public') : t('trainingTemplates.editor.info.private')}
        </p>
      </div>
    </div>
  );
}
