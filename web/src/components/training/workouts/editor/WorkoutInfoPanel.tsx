import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LibraryVisibility, WorkoutFormat, type FoodTagDto } from '@/api/generated';
import {
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  applyPreset,
  buildConfig,
  circuitMinutes,
  isCircuitDraft,
  setFormatField,
  setScoring,
  summarize,
  switchFormat,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import LibraryTagPickerPopover from '@/components/library/LibraryTagPickerPopover';
import { WorkoutPresetMenu } from '@/components/training/workouts/WorkoutPresetCards';
import WorkoutSetupFields, { type SetupInputKey } from '@/components/training/workouts/WorkoutSetupFields';
import WorkoutVisibilityControl from '@/components/training/workouts/WorkoutVisibilityControl';
import {
  FORMAT_ICONS,
  FORMAT_NAME_KEYS,
  WORKOUT_FORMATS,
  totalMinutes,
} from '@/components/training/workouts/workoutFormatModel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';

type Edit = (update: (draft: WorkoutDraft) => WorkoutDraft) => void;

export interface TagsControl {
  /** The caller's tags on this workout. */
  assigned: FoodTagDto[];
  /** True while a replace call is in flight. */
  isReplacing: boolean;
  /** Called with the full desired tag set. */
  onReplace: (ids: string[]) => void;
}

interface Props {
  draft: WorkoutDraft;
  /** The workout belongs to another trainer: every control but the tags is read-only. */
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  edit: Edit;
  tags: TagsControl;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col justify-between">
      <span className="text-meta break-words text-muted-foreground">{label}</span>
      <span className="truncate text-body font-bold text-ink">{value}</span>
    </div>
  );
}

function SummaryCard({ draft }: { draft: WorkoutDraft }) {
  const { t } = useTranslation();
  const summary = useMemo(() => summarize(draft), [draft]);
  const config = buildConfig(draft.format, draft.fields, draft.scoring);
  const totalMin = totalMinutes(draft.format, config);
  const work = (config?.workSeconds ?? 0) * summary.workSlots;

  let big: string;
  let unit: string;
  let stats: { label: string; value: string }[];
  switch (draft.format) {
    case WorkoutFormat.Standard:
      if (isCircuitDraft(draft)) {
        big = `~${circuitMinutes(draft)}`;
        unit = t('workoutsPage.drawer.units.min');
        stats = [
          { label: t('workoutsPage.editor.summary.rounds'), value: String(summary.rounds) },
          { label: t('workoutsPage.editor.summary.exercises'), value: String(summary.exercises) },
          { label: t('workoutsPage.editor.summary.sets'), value: String(summary.sets) },
        ];
        break;
      }
      big = String(summary.sets);
      unit = t('workoutsPage.editor.summary.unitSets');
      stats = [
        { label: t('workoutsPage.editor.summary.exercises'), value: String(summary.exercises) },
        { label: t('workoutsPage.editor.summary.sets'), value: String(summary.sets) },
        { label: t('workoutsPage.editor.summary.supersets'), value: String(summary.supersets) },
      ];
      break;
    case WorkoutFormat.ForTime:
      big = config?.timeCapSeconds ? String(Math.round((config.timeCapSeconds / 60) * 10) / 10) : '—';
      unit = t(config?.timeCapSeconds ? 'workoutsPage.editor.summary.unitCap' : 'workoutsPage.setup.noCap');
      stats = [
        { label: t('workoutsPage.editor.summary.rounds'), value: String(summary.rounds) },
        { label: t('workoutsPage.editor.summary.steps'), value: String(summary.exercises) },
        { label: t('workoutsPage.editor.summary.repsPerRound'), value: String(summary.reps) },
      ];
      break;
    case WorkoutFormat.AMRAP:
      big = String(Math.round(((config?.timeCapSeconds ?? 0) / 60) * 10) / 10);
      unit = t('workoutsPage.drawer.units.min');
      stats = [
        { label: t('workoutsPage.editor.summary.exercises'), value: String(summary.exercises) },
        { label: t('workoutsPage.editor.summary.repsPerRound'), value: String(summary.reps) },
      ];
      break;
    case WorkoutFormat.EMOM:
      big = String(totalMin ?? 0);
      unit = t('workoutsPage.drawer.units.min');
      stats = [
        { label: t('workoutsPage.editor.summary.exercises'), value: String(summary.exercises) },
        { label: t('workoutsPage.editor.summary.workMinutes'), value: String(summary.workSlots) },
        { label: t('workoutsPage.editor.summary.restMinutes'), value: String(Math.max(summary.totalSlots - summary.workSlots, 0)) },
      ];
      break;
    default:
      big = String(totalMin ?? 0);
      unit = t('workoutsPage.drawer.units.min');
      stats = [
        { label: t('workoutsPage.editor.summary.exercises'), value: String(summary.exercises) },
        { label: t('workoutsPage.editor.summary.rounds'), value: String(summary.totalSlots) },
        { label: t('workoutsPage.editor.summary.work'), value: `${Math.floor(work / 60)}:${String(work % 60).padStart(2, '0')}` },
      ];
  }

  return (
    <section
      aria-label={t('workoutsPage.editor.summary.title')}
      className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-3.5 shadow-panel"
    >
      <h3 className="text-label font-bold tracking-label text-muted-foreground uppercase">{t('workoutsPage.editor.summary.title')}</h3>
      <div className="flex items-baseline gap-1.5">
        <span data-testid="summary-big" className="font-display text-auth-title font-semibold text-training-ink">
          {big}
        </span>
        <span className="text-copy text-muted-foreground">{unit}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <Stat key={stat.label} label={stat.label} value={stat.value} />
        ))}
      </div>
    </section>
  );
}

/** The "Workout info" tab: name, note, format, the format's numbers, summary, visibility and tags. */
export default function WorkoutInfoPanel({ draft, readOnly, invalid, edit, tags }: Props) {
  const { t } = useTranslation();
  const format = draft.format;
  const isInvalid = (key: SetupInputKey) => invalid.has(key === 'restBetweenExercises' || key === 'restBetweenSets' ? key : `field:${key}`);
  const total = totalMinutes(format, buildConfig(format, draft.fields, draft.scoring));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3 pb-4.5">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="workout-editor-name">
          {t('workoutsPage.drawer.name')} <span className="text-destructive">*</span>
        </Label>
        <Input
          id="workout-editor-name"
          value={draft.name}
          maxLength={MAX_NAME_LENGTH}
          disabled={readOnly}
          aria-invalid={invalid.has('name')}
          placeholder={t('workoutsPage.drawer.namePlaceholder')}
          className="h-9.5 text-copy font-semibold"
          onChange={(event) => edit((current) => ({ ...current, name: event.target.value }))}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="workout-editor-notes">{t('workoutsPage.drawer.notes')}</Label>
        <Textarea
          id="workout-editor-notes"
          value={draft.notes}
          rows={3}
          maxLength={MAX_NOTES_LENGTH}
          disabled={readOnly}
          aria-invalid={invalid.has('notes')}
          onChange={(event) => edit((current) => ({ ...current, notes: event.target.value }))}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-label font-bold tracking-label text-muted-foreground uppercase">{t('workoutsPage.setup.title')}</span>
        {!readOnly && <WorkoutPresetMenu onPick={(preset) => edit((current) => applyPreset(current, preset))} />}
      </div>

      <div className="flex flex-col gap-2">
        <span id="workout-editor-format-label" className="text-label font-bold tracking-label text-muted-foreground uppercase">
          {t('workoutsPage.drawer.format')}
        </span>
        <div role="group" aria-labelledby="workout-editor-format-label" className="flex flex-wrap gap-1.5">
          {WORKOUT_FORMATS.map((option) => {
            const Icon = FORMAT_ICONS[option];
            const active = option === format;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                disabled={readOnly}
                onClick={() => edit((current) => switchFormat(current, option))}
                className={cn(
                  'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                  active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" style={{ color: FORMAT_COLORS[option] }} />
                {t(FORMAT_NAME_KEYS[option])}
              </button>
            );
          })}
        </div>
      </div>

      <WorkoutSetupFields
        format={format}
        fields={draft.fields}
        scoring={draft.scoring}
        restBetweenExercises={draft.restBetweenExercises}
        restBetweenSets={{ value: draft.restBetweenSets, onChange: (value) => edit((current) => ({ ...current, restBetweenSets: value })) }}
        disabled={readOnly}
        invalid={isInvalid}
        onField={(id, value) => edit((current) => setFormatField(current, id, value))}
        onScoring={(scoring) => edit((current) => setScoring(current, scoring))}
        onRestBetweenExercises={(value) => edit((current) => ({ ...current, restBetweenExercises: value }))}
      />
      {total !== undefined && (
        <p className="-mt-2 text-body text-muted-foreground">{t('workoutsPage.drawer.total', { minutes: total })}</p>
      )}
      <p className="text-meta leading-snug text-muted-foreground">{t(`workoutsPage.drawer.formatHint.${format}`)}</p>

      <SummaryCard draft={draft} />

      {!readOnly && (
        <WorkoutVisibilityControl
          value={draft.visibility}
          onChange={(visibility: LibraryVisibility) => edit((current) => ({ ...current, visibility }))}
        />
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="workout-editor-tags">{t('workoutsPage.editor.tags.label')}</Label>
        <LibraryTagPickerPopover
          id="workout-editor-tags"
          assignedTags={tags.assigned}
          isReplacing={tags.isReplacing}
          onReplace={tags.onReplace}
        />
      </div>
    </div>
  );
}
