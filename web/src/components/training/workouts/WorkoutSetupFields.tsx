import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react';
import { WorkoutFormat, type WorkoutScoring } from '@/api/generated';
import { UnitInput } from '@/components/training/workouts/editor/EditorControls';
import {
  FORMAT_FIELDS,
  MAX_ROUNDS,
  MIN_ROUNDS,
  SCORING_OPTIONS,
  effectiveScoring,
  hasRoundRest,
  isCircuit,
  roundsCount,
  usesRounds,
  type FormatFieldId,
  type FormatFieldValues,
} from '@/components/training/workouts/workoutFormatModel';
import { cn } from '@/lib/utils';

const UNIT_KEYS = { min: 'workoutsPage.drawer.units.min', s: 'workoutsPage.drawer.units.s', none: null } as const;
const S = 'workoutsPage.setup';

/** Which input a validation problem sits on. */
export type SetupInputKey = FormatFieldId | 'restBetweenExercises' | 'restBetweenSets';

interface Props {
  format: WorkoutFormat;
  fields: FormatFieldValues;
  /** What the client records; null shows the format's default as chosen without writing it. */
  scoring: WorkoutScoring | null;
  restBetweenExercises: string;
  /** The editor's rest between sets, shown on a single-round Sets & reps workout. The drawer passes none. */
  restBetweenSets?: { value: string; onChange: (value: string) => void };
  disabled?: boolean;
  invalid: (key: SetupInputKey) => boolean;
  onField: (id: FormatFieldId, value: string) => void;
  /** Called with a scoring the coach picked; the format's default while none is stored is not reported. */
  onScoring: (scoring: WorkoutScoring) => void;
  onRestBetweenExercises: (value: string) => void;
}

function Field({ label, required = false, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-body font-semibold text-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {children}
    </div>
  );
}

interface StepperProps {
  value: string;
  count: number;
  disabled: boolean;
  invalid: boolean;
  onChange: (value: string) => void;
}

/** Rounds as − / number / +. The number can also be typed; an empty one reads as 1 round. */
function RoundsStepper({ value, count, disabled, invalid, onChange }: StepperProps) {
  const { t } = useTranslation();
  const button =
    'flex size-9.5 shrink-0 cursor-pointer items-center justify-center rounded-field border border-input bg-background text-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={t(`${S}.roundsFewer`)}
        disabled={disabled || count <= MIN_ROUNDS}
        onClick={() => onChange(String(count - 1))}
        className={button}
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <UnitInput
        label={t('workoutsPage.drawer.fields.rounds')}
        value={value}
        placeholder="1"
        disabled={disabled}
        invalid={invalid}
        className="min-w-0 flex-1 [&_input]:h-9.5 [&_input]:text-center"
        onChange={onChange}
      />
      <button
        type="button"
        aria-label={t(`${S}.roundsMore`)}
        disabled={disabled || count >= MAX_ROUNDS}
        onClick={() => onChange(String(count + 1))}
        className={button}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The setup inputs of a workout, shared by the New workout drawer and the editor's Workout info tab: rounds, time cap,
 * rest between rounds (from 2 rounds), rest between exercises, and what the client records. Which inputs show follows
 * the format.
 */
export default function WorkoutSetupFields({
  format,
  fields,
  scoring,
  restBetweenExercises,
  restBetweenSets,
  disabled = false,
  invalid,
  onField,
  onScoring,
  onRestBetweenExercises,
}: Props) {
  const { t } = useTranslation();
  const circuit = isCircuit(format, fields);
  const chosen = effectiveScoring(format, scoring);
  const none = t(`${S}.none`);
  const secondsUnit = t('workoutsPage.drawer.units.s');

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-x-2 gap-y-3">
        {usesRounds(format) && (
          <Field label={t('workoutsPage.drawer.fields.rounds')}>
            <RoundsStepper
              value={fields.rounds}
              count={roundsCount(format, fields)}
              disabled={disabled}
              invalid={invalid('rounds')}
              onChange={(value) => onField('rounds', value)}
            />
          </Field>
        )}
        {FORMAT_FIELDS[format].map((spec) => {
          const unitKey = UNIT_KEYS[spec.unit];
          const label = t(`workoutsPage.drawer.fields.${spec.id}`);
          return (
            <Field key={spec.id} label={label} required={!spec.optional}>
              <UnitInput
                label={label}
                value={fields[spec.id]}
                unit={unitKey ? t(unitKey) : undefined}
                placeholder={spec.optional ? t(`${S}.noLimit`) : undefined}
                inputMode={spec.unit === 'min' ? 'decimal' : 'numeric'}
                disabled={disabled}
                invalid={invalid(spec.id)}
                className="[&_input]:h-9.5"
                onChange={(value) => onField(spec.id, value)}
              />
            </Field>
          );
        })}
        {hasRoundRest(format, fields) && (
          <Field label={t(`${S}.restBetweenRounds`)}>
            <UnitInput
              label={t(`${S}.restBetweenRounds`)}
              value={fields.restBetweenRounds}
              unit={secondsUnit}
              placeholder={none}
              disabled={disabled}
              invalid={invalid('restBetweenRounds')}
              className="[&_input]:h-9.5"
              onChange={(value) => onField('restBetweenRounds', value)}
            />
          </Field>
        )}
        {format === WorkoutFormat.Standard && (
          <>
            {restBetweenSets && !circuit && (
              <Field label={t('workoutsPage.editor.info.restBetweenSets')}>
                <UnitInput
                  label={t('workoutsPage.editor.info.restBetweenSets')}
                  value={restBetweenSets.value}
                  unit={secondsUnit}
                  disabled={disabled}
                  invalid={invalid('restBetweenSets')}
                  className="[&_input]:h-9.5"
                  onChange={restBetweenSets.onChange}
                />
              </Field>
            )}
            <Field label={t('workoutsPage.editor.info.restBetweenExercises')}>
              <UnitInput
                label={t('workoutsPage.editor.info.restBetweenExercises')}
                value={restBetweenExercises}
                unit={secondsUnit}
                disabled={disabled}
                invalid={invalid('restBetweenExercises')}
                className="[&_input]:h-9.5"
                onChange={onRestBetweenExercises}
              />
            </Field>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <span id="workout-records-label" className="text-body font-semibold text-foreground">
          {t(`${S}.recordsLabel`)}
        </span>
        <div
          role="group"
          aria-labelledby="workout-records-label"
          className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-field border border-input"
        >
          {SCORING_OPTIONS[format].map((option) => {
            const active = option === chosen;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => {
                  // Picking the default while none is stored changes nothing, so nothing gets written.
                  if (!active || scoring !== null) {
                    onScoring(option);
                  }
                }}
                className={cn(
                  'h-9 cursor-pointer border-l border-input px-2 text-body font-semibold outline-none first:border-l-0 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                  active ? 'bg-ink text-primary-foreground' : 'bg-background text-ink hover:bg-muted',
                )}
              >
                {t(`${S}.records.${option}`)}
              </button>
            );
          })}
        </div>
        <p className="text-meta leading-snug text-muted-foreground">{t(`${S}.recordsHint.${chosen}`)}</p>
      </div>

      {circuit && <p className="text-meta leading-snug text-muted-foreground">{t(`${S}.circuitNote`)}</p>}
    </div>
  );
}
