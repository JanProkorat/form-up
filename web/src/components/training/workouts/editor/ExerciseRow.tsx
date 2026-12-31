import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { useSortable } from '@dnd-kit/react/sortable';
import { ChevronDown, ChevronRight, Link2, Unlink2 } from 'lucide-react';
import { MovementType, WorkoutFormat } from '@/api/generated';
import { decimalText } from '@/lib/figures';
import ExerciseCell from '@/components/training/workouts/editor/ExerciseCell';
import { SelectField, UnitInput } from '@/components/training/workouts/editor/EditorControls';
import SetMessages from '@/components/training/workouts/editor/SetMessages';
import SetTable from '@/components/training/workouts/editor/SetTable';
import {
  LIBRARY_DRAG,
  ROW_DRAG,
} from '@/components/training/workouts/editor/workout-editor-drag';
import {
  MAX_GOAL_LENGTH,
  isCircuitDraft,
  linkWithPrevious,
  patchExercise,
  patchTarget,
  removeExercise,
  setPath,
  slotOwner,
  toggleSlot,
  totalRoundsOf,
  unlinkExercise,
  type CopyControl,
  type DraftExercise,
  type DraftSet,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { FORMAT_CAPABILITIES, MEASURE_TARGET, STEP_MEASURES } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';

interface PickerProps {
  draft: WorkoutDraft;
  exercise: DraftExercise;
  readOnly: boolean;
  edit: (update: (draft: WorkoutDraft) => WorkoutDraft) => void;
}

/** "Runs in minutes / rounds": one toggle per slot. A slot another exercise holds is disabled (one exercise per minute). */
function SlotPicker({ draft, exercise, readOnly, edit }: PickerProps) {
  const { t } = useTranslation();
  const total = totalRoundsOf(draft);
  const unit = draft.format === WorkoutFormat.EMOM ? 'minute' : 'round';
  const color = FORMAT_COLORS[draft.format];
  return (
    <div role="group" aria-label={t(`workoutsPage.editor.slots.${unit}sOf`, { name: exercise.exerciseName })} className="flex flex-wrap gap-1">
      {Array.from({ length: total }, (_, index) => index + 1).map((slot) => {
        const owner = slotOwner(draft.exercises, slot);
        const mine = owner?.key === exercise.key;
        const taken = owner !== undefined && !mine;
        return (
          <button
            key={slot}
            type="button"
            aria-pressed={mine}
            aria-label={t(`workoutsPage.editor.slots.${unit}`, { number: slot })}
            title={taken ? t('workoutsPage.editor.slots.taken', { name: owner.exerciseName }) : undefined}
            disabled={readOnly || taken}
            onClick={() => edit((current) => toggleSlot(current, exercise.key, slot))}
            style={mine ? { borderColor: color, color, background: FORMAT_BG_COLORS[draft.format] } : undefined}
            className={cn(
              'h-6.5 min-w-5.5 cursor-pointer rounded-md border px-1 text-meta outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed',
              mine ? 'font-bold' : 'border-line font-medium text-muted-foreground hover:text-ink',
              taken && 'opacity-40',
            )}
          >
            {slot}
          </button>
        );
      })}
    </div>
  );
}

function targetPatch(field: 'reps' | 'durationSeconds' | 'distanceMeters', value: string): Partial<DraftSet> {
  return field === 'reps' ? { reps: value } : field === 'durationSeconds' ? { durationSeconds: value } : { distanceMeters: value };
}

/** One line of a collapsed Sets & reps exercise: "3 × 8–10 · 26 kg". */
function setLine(exercise: DraftExercise): string {
  const first = exercise.sets[0];
  if (!first) {
    return '';
  }
  const reps = first.repsMax ? `${first.reps}–${first.repsMax}` : first.reps;
  return [`${exercise.sets.length} × ${reps || '—'}`, first.weightKg ? `${decimalText(first.weightKg)} kg` : ''].filter(Boolean).join(' · ');
}

interface Props {
  draft: WorkoutDraft;
  exercise: DraftExercise;
  index: number;
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  /** Where the row sits in its superset: the bar spans the group and the first row carries the label. */
  superset: 'start' | 'middle' | 'end' | null;
  edit: (update: (draft: WorkoutDraft) => WorkoutDraft) => void;
  /** Present for the owner; lets a copy row offer "Save as my exercise". */
  copies?: CopyControl;
  /** Sortable group of the row; rows of one list share it. Defaults to the workout editor's. */
  group?: string;
  /** The row lives in a session block: no supersets, minute / round slots, Tabata goal or rep ranges. */
  sessionRules?: boolean;
  /** With `sessionRules`, still offers the rep-max input: a client's plan accepts rep ranges. */
  repRanges?: boolean;
}

interface SortableState {
  ref: Ref<HTMLLIElement>;
  handleRef: Ref<HTMLButtonElement>;
  isDragging: boolean;
  isDropTarget: boolean;
}

interface BodyProps extends Props {
  /** Null for a read-only row, which is a plain list item with no drag attributes. */
  sortable: SortableState | null;
}

function RowBody({ draft, exercise, index, readOnly, invalid, superset, edit, copies, sessionRules = false, repRanges = false, sortable }: BodyProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);
  const ref = sortable?.ref;
  const handleRef = sortable?.handleRef;
  const isDragging = sortable?.isDragging ?? false;
  const isDropTarget = sortable?.isDropTarget ?? false;
  const format = draft.format;
  const capabilities = FORMAT_CAPABILITIES[format];
  // Sets & reps with 2+ rounds: one target per round instead of a table of sets.
  const circuit = isCircuitDraft(draft);
  const name = exercise.exerciseName;
  const first = exercise.sets[0];
  const targetField = MEASURE_TARGET[exercise.movementType];
  const grouped = exercise.supersetGroup !== null;
  const bad = (field: 'reps' | 'durationSeconds' | 'distanceMeters' | 'weightKg') =>
    first !== undefined && invalid.has(setPath(exercise.key, first.key, field));

  const measureOptions = STEP_MEASURES.map((measure) => ({ value: measure, label: t(`workoutsPage.editor.measure.${measure}`) }));
  const measure = (
    <SelectField
      label={t('workoutsPage.editor.measure.of', { name })}
      value={exercise.movementType === MovementType.RepsForTime ? MovementType.Reps : exercise.movementType}
      disabled={readOnly}
      options={measureOptions}
      className="w-28"
      onChange={(value) => {
        const next = STEP_MEASURES.find((candidate) => candidate === value);
        if (next) {
          edit((current) => patchExercise(current, exercise.key, { movementType: next }));
        }
      }}
    />
  );

  const targetInput = (
    <UnitInput
      label={t('workoutsPage.editor.target.of', { name })}
      value={targetField === 'reps' ? (first?.reps ?? '') : targetField === 'durationSeconds' ? (first?.durationSeconds ?? '') : (first?.distanceMeters ?? '')}
      unit={targetField === 'durationSeconds' ? 's' : targetField === 'distanceMeters' ? 'm' : undefined}
      disabled={readOnly}
      invalid={bad(targetField)}
      className="w-24"
      onChange={(value) => edit((current) => patchTarget(current, exercise.key, targetPatch(targetField, value)))}
    />
  );

  const weightInput = (
    <UnitInput
      label={t('workoutsPage.editor.weightOf', { name })}
      value={first?.weightKg ?? ''}
      unit="kg"
      inputMode="decimal"
      disabled={readOnly}
      invalid={bad('weightKg')}
      className="w-24"
      onChange={(value) => edit((current) => patchTarget(current, exercise.key, { weightKg: value }))}
    />
  );

  return (
    <li
      ref={ref}
      data-testid="workout-exercise-row"
      aria-label={name}
      className={cn(
        'relative flex flex-col gap-2 border-t border-line py-2 first:border-t-0',
        isDragging && 'opacity-50',
        isDropTarget && !isDragging && 'border-t-2 border-t-ink',
      )}
    >
      {superset !== null && (
        <>
          <span
            aria-hidden="true"
            className={cn(
              'absolute -left-3.5 w-1 rounded-sm bg-training',
              superset === 'start' ? 'top-3' : 'top-0',
              superset === 'end' ? 'bottom-3' : 'bottom-0',
            )}
          />
          {superset === 'start' && (
            <span className="absolute -top-2.5 right-10 inline-flex h-5 items-center rounded-full bg-training-soft px-2 text-meta font-bold text-training-ink">
              {t('workoutsPage.editor.superset.badge')}
            </span>
          )}
        </>
      )}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        {format === WorkoutFormat.ForTime && (
          <span
            aria-hidden="true"
            className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-meta font-bold text-primary-foreground"
          >
            {index + 1}
          </span>
        )}
        <ExerciseCell
          exercise={exercise}
          readOnly={readOnly}
          handleRef={handleRef}
          noteInvalid={invalid.has(`note:${exercise.key}`)}
          onNoteChange={(notes) => edit((current) => patchExercise(current, exercise.key, { notes }))}
          onRemove={() => edit((current) => removeExercise(current, exercise.key))}
          copy={
            copies && !readOnly && copies.copyIds.has(exercise.exerciseExternalId)
              ? {
                  saveBlocked: copies.saveBlocked,
                  saving: copies.savingCopyId === exercise.exerciseExternalId,
                  onSave: () => copies.onSave(exercise.exerciseExternalId),
                }
              : undefined
          }
        />
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
          {format === WorkoutFormat.Standard && (
            <>
              {measure}
              {circuit && (
                <>
                  {targetInput}
                  {weightInput}
                </>
              )}
              {!circuit && !expanded && <span className="text-copy font-semibold text-ink">{setLine(exercise)}</span>}
              {capabilities.supersets && !sessionRules && !readOnly && index > 0 && !grouped && (
                <button
                  type="button"
                  aria-label={t('workoutsPage.editor.superset.link', { name })}
                  title={t('workoutsPage.editor.superset.link', { name })}
                  onClick={() => edit((current) => ({ ...current, exercises: linkWithPrevious(current.exercises, index) }))}
                  className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Link2 className="size-4" aria-hidden="true" />
                </button>
              )}
              {capabilities.supersets && !sessionRules && !readOnly && grouped && (
                <button
                  type="button"
                  aria-label={t('workoutsPage.editor.superset.unlink', { name })}
                  title={t('workoutsPage.editor.superset.unlink', { name })}
                  onClick={() => edit((current) => ({ ...current, exercises: unlinkExercise(current.exercises, index) }))}
                  className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Unlink2 className="size-4" aria-hidden="true" />
                </button>
              )}
              {!circuit && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={t(expanded ? 'workoutsPage.editor.row.collapse' : 'workoutsPage.editor.row.expand', { name })}
                onClick={() => setExpanded((open) => !open)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {expanded ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
              </button>
              )}
            </>
          )}
          {format === WorkoutFormat.ForTime && (
            <>
              {measure}
              {targetInput}
              {weightInput}
            </>
          )}
          {format === WorkoutFormat.AMRAP && (
            <>
              {targetInput}
              {weightInput}
            </>
          )}
          {format === WorkoutFormat.EMOM && (
            <>
              {targetInput}
              {weightInput}
            </>
          )}
          {format === WorkoutFormat.Tabata && !sessionRules && (
            <UnitInput
              label={t('workoutsPage.editor.goal.of', { name })}
              value={exercise.goal}
              placeholder={t('workoutsPage.editor.goal.placeholder')}
              inputMode="text"
              maxLength={MAX_GOAL_LENGTH}
              disabled={readOnly}
              invalid={invalid.has(`goal:${exercise.key}`)}
              className="w-35"
              onChange={(goal) => edit((current) => patchExercise(current, exercise.key, { goal }))}
            />
          )}
        </div>
      </div>
      {first && !(format === WorkoutFormat.Standard && !circuit && expanded) && (
        <SetMessages exercise={exercise} sets={format === WorkoutFormat.Standard && !circuit ? exercise.sets : [first]} invalid={invalid} className="pl-7 text-meta text-destructive" />
      )}
      {capabilities.slots && !sessionRules && (
        <div className="pl-7">
          <SlotPicker draft={draft} exercise={exercise} readOnly={readOnly} edit={edit} />
        </div>
      )}
      {format === WorkoutFormat.Standard && !circuit && expanded && (
        <div className="pl-7">
          <SetTable exercise={exercise} readOnly={readOnly} invalid={invalid} edit={edit} hideRepsMax={sessionRules && !repRanges} />
        </div>
      )}
    </li>
  );
}

/** A row that can be dragged: the sortable hook lives here so a read-only row never gets its attributes. */
function SortableRow(props: Props) {
  const { exercise, index } = props;
  const sortable = useSortable({
    id: exercise.key,
    index,
    group: props.group ?? ROW_DRAG,
    type: ROW_DRAG,
    accept: [ROW_DRAG, LIBRARY_DRAG],
    plugins: [],
    data: { kind: 'row', key: exercise.key, name: exercise.exerciseName },
  });
  return <RowBody {...props} sortable={sortable} />;
}

/** One exercise of the workout, with the fields its format plans (sets table, step target, minute / round picker). */
export default function ExerciseRow(props: Props) {
  return props.readOnly ? <RowBody {...props} sortable={null} /> : <SortableRow {...props} />;
}
