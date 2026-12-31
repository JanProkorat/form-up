import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { MovementType, SetType } from '@/api/generated';
import { SelectField, UnitInput } from '@/components/training/workouts/editor/EditorControls';
import SetMessages from '@/components/training/workouts/editor/SetMessages';
import {
  addSet,
  patchSet,
  removeSet,
  setPath,
  type DraftExercise,
  type DraftSet,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { MEASURE_TARGET } from '@/components/training/workouts/workoutFormatModel';

const COLUMNS = 'grid grid-cols-[1.75rem_6.5rem_minmax(8rem,1.4fr)_minmax(4.5rem,1fr)_minmax(3.5rem,0.7fr)_minmax(4.5rem,1fr)_1.5rem] items-center gap-2';
const SET_TYPES: readonly SetType[] = [SetType.Normal, SetType.Warmup, SetType.Dropset];

interface Props {
  exercise: DraftExercise;
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  edit: (update: (draft: WorkoutDraft) => WorkoutDraft) => void;
  /** Leaves out the upper bound of a rep range, for lists that refuse ranges (session blocks). */
  hideRepsMax?: boolean;
}

/** The planned sets of one Sets & reps exercise: type, the measure's target (reps or a range, time, distance), weight, RPE, rest. */
export default function SetTable({ exercise, readOnly, invalid, edit, hideRepsMax = false }: Props) {
  const { t } = useTranslation();
  const target = MEASURE_TARGET[exercise.movementType];
  const targetKey = exercise.movementType === MovementType.Time ? 'time' : exercise.movementType === MovementType.Distance ? 'distance' : 'reps';

  function patch(set: DraftSet, value: Partial<DraftSet>) {
    edit((draft) => patchSet(draft, exercise.key, set.key, value));
  }

  return (
    <div className="overflow-x-auto rounded-xl bg-muted">
    <div className="flex min-w-136 flex-col gap-1.5 px-3 py-2">
      <div className={`${COLUMNS} text-meta font-semibold text-muted-foreground`}>
        <span>{t('workoutsPage.editor.set.number')}</span>
        <span>{t('workoutsPage.editor.set.type')}</span>
        <span>{t(`workoutsPage.editor.set.${targetKey}`)}</span>
        <span>{t('workoutsPage.editor.set.weight')}</span>
        <span>{t('workoutsPage.editor.set.rpe')}</span>
        <span>{t('workoutsPage.editor.set.rest')}</span>
        <span />
      </div>
      {exercise.sets.map((set, index) => {
        const bad = (field: keyof DraftSet) => invalid.has(setPath(exercise.key, set.key, field));
        const label = (field: string) => t(`workoutsPage.editor.set.${field}Of`, { name: exercise.exerciseName, number: index + 1 });
        const typeOptions = (SET_TYPES.includes(set.type) ? SET_TYPES : [...SET_TYPES, set.type]).map((type) => ({
          value: type,
          label: t(`workoutsPage.editor.setType.${type}`),
        }));
        return (
          <div key={set.key} className="flex flex-col gap-1">
            <div className={COLUMNS}>
              <span className="text-body font-semibold text-ink">{index + 1}</span>
              <SelectField
                label={label('type')}
                value={set.type}
                disabled={readOnly}
                options={typeOptions}
                onChange={(value) => {
                  const type = Object.values(SetType).find((candidate) => candidate === value);
                  if (type) {
                    patch(set, { type });
                  }
                }}
              />
              {target === 'reps' ? (
                <div className="flex min-w-0 items-center gap-1">
                  <UnitInput
                    label={label('reps')}
                    value={set.reps}
                    disabled={readOnly}
                    invalid={bad('reps')}
                    onChange={(value) => patch(set, { reps: value })}
                  />
                  {!hideRepsMax && (
                    <>
                      <span className="text-muted-foreground" aria-hidden="true">
                        –
                      </span>
                      <UnitInput
                        label={label('repsMax')}
                        value={set.repsMax}
                        disabled={readOnly}
                        invalid={bad('repsMax')}
                        onChange={(value) => patch(set, { repsMax: value })}
                      />
                    </>
                  )}
                </div>
              ) : target === 'durationSeconds' ? (
                <UnitInput
                  label={label('time')}
                  value={set.durationSeconds}
                  unit="s"
                  disabled={readOnly}
                  invalid={bad('durationSeconds')}
                  onChange={(value) => patch(set, { durationSeconds: value })}
                />
              ) : (
                <UnitInput
                  label={label('distance')}
                  value={set.distanceMeters}
                  unit="m"
                  disabled={readOnly}
                  invalid={bad('distanceMeters')}
                  onChange={(value) => patch(set, { distanceMeters: value })}
                />
              )}
              <UnitInput
                label={label('weight')}
                value={set.weightKg}
                unit="kg"
                inputMode="decimal"
                disabled={readOnly}
                invalid={bad('weightKg')}
                onChange={(value) => patch(set, { weightKg: value })}
              />
              <UnitInput
                label={label('rpe')}
                value={set.rpe}
                inputMode="decimal"
                disabled={readOnly}
                invalid={bad('rpe')}
                onChange={(value) => patch(set, { rpe: value })}
              />
              <UnitInput
                label={label('rest')}
                value={set.restSeconds}
                unit="s"
                disabled={readOnly}
                invalid={bad('restSeconds')}
                onChange={(value) => patch(set, { restSeconds: value })}
              />
              {readOnly ? (
                <span />
              ) : (
                <button
                  type="button"
                  aria-label={label('remove')}
                  onClick={() => edit((draft) => removeSet(draft, exercise.key, set.key))}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <SetMessages exercise={exercise} sets={[set]} invalid={invalid} />
          </div>
        );
      })}
      {!readOnly && (
        <button
          type="button"
          onClick={() => edit((draft) => addSet(draft, exercise.key))}
          aria-label={t('workoutsPage.editor.set.addFor', { name: exercise.exerciseName })}
          className="flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line text-body font-semibold text-muted-foreground outline-none hover:border-ink hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          {t('workoutsPage.editor.set.add')}
        </button>
      )}
    </div>
    </div>
  );
}
