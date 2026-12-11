import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { WorkoutFormat, type CreateWorkoutTemplateRequest, type WorkoutScoring, type WorkoutTemplateResponse } from '@/api/generated';
import {
  EMPTY_VALUES,
  FIELD_IDS,
  FORMAT_ICONS,
  FORMAT_NAME_KEYS,
  WORKOUT_FORMATS,
  buildCreateRequest,
  buildWodConfig,
  fieldsForFormat,
  scoringAfterSwitch,
  totalMinutes,
  workoutFormSchema,
  type FormatFieldId,
  type WorkoutFormValues,
} from '@/components/training/workouts/workoutFormatModel';
import { WorkoutPresetCards } from '@/components/training/workouts/WorkoutPresetCards';
import { presetSetup, type WorkoutPreset } from '@/components/training/workouts/workoutPresets';
import WorkoutSetupFields, { type SetupInputKey } from '@/components/training/workouts/WorkoutSetupFields';
import WorkoutVisibilityControl, { PICKER_PILL_CLASS } from '@/components/training/workouts/WorkoutVisibilityControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { FORMAT_COLORS } from '@/constants/training';
import { useCreateWorkout } from '@/hooks/useWorkoutsQueries';
import { getApiErrorMessage, getProblemBody, showError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';

/** The message key of the first failed form field, in reading order. */
function firstErrorKey(errors: FieldErrors<WorkoutFormValues>): string | null {
  const fieldErrors = FIELD_IDS.map((id) => errors.fields?.[id]);
  for (const candidate of [errors.name, errors.notes, ...fieldErrors, errors.restBetweenExercises]) {
    if (candidate?.message) {
      return candidate.message;
    }
  }
  return null;
}

/** Whether a 400 body names the workout name as a failed field. */
function namesTheNameField(error: unknown): boolean {
  const errors = getProblemBody(error)?.errors;
  return (
    Array.isArray(errors) &&
    errors.some((entry: unknown) => {
      const name = typeof entry === 'object' && entry !== null ? (entry as { name?: unknown }).name : undefined;
      return typeof name === 'string' && /name/i.test(name) && !/format/i.test(name);
    })
  );
}

interface FormProps {
  create: (request: CreateWorkoutTemplateRequest) => Promise<WorkoutTemplateResponse>;
  pending: boolean;
  onCancel: () => void;
  onCreated: (templateId: string) => void;
}

function NewWorkoutForm({ create, pending, onCancel, onCreated }: FormProps) {
  const { t } = useTranslation();
  const form = useForm<WorkoutFormValues>({
    resolver: zodResolver(workoutFormSchema),
    defaultValues: EMPTY_VALUES,
  });
  const { register, setValue, setError, clearErrors, control } = form;
  const errors = form.formState.errors;
  const format = useWatch({ control, name: 'format' });
  const visibility = useWatch({ control, name: 'visibility' });
  const fields = useWatch({ control, name: 'fields' });
  const scoring = useWatch({ control, name: 'scoring' });
  const restBetweenExercises = useWatch({ control, name: 'restBetweenExercises' });
  const [serverError, setServerError] = useState<string | null>(null);

  function pickFormat(next: WorkoutFormat) {
    setValue('format', next, { shouldDirty: true });
    setValue('fields', fieldsForFormat(next), { shouldDirty: true });
    setValue('scoring', scoringAfterSwitch(next, scoring), { shouldDirty: true });
    if (next !== WorkoutFormat.Standard) {
      setValue('restBetweenExercises', '', { shouldDirty: true });
    }
    clearErrors(['fields', 'restBetweenExercises']);
    setServerError(null);
  }

  /** A preset only fills the setup fields; the name, note and library stay as typed. */
  function pickPreset(preset: WorkoutPreset) {
    const setup = presetSetup(preset);
    setValue('format', setup.format, { shouldDirty: true });
    setValue('fields', setup.fields, { shouldDirty: true });
    setValue('scoring', setup.scoring, { shouldDirty: true });
    setValue('restBetweenExercises', setup.restBetweenExercises, { shouldDirty: true });
    clearErrors(['fields', 'restBetweenExercises']);
    setServerError(null);
  }

  function setField(id: FormatFieldId, value: string) {
    setValue(`fields.${id}`, value, { shouldDirty: true });
    clearErrors(`fields.${id}`);
  }

  function isInvalid(key: SetupInputKey): boolean {
    if (key === 'restBetweenExercises') {
      return Boolean(errors.restBetweenExercises);
    }
    return key === 'restBetweenSets' ? false : Boolean(errors.fields?.[key]);
  }

  /** A refused save names the first problem in a toast too; the form stays as typed. */
  function onInvalid(invalidErrors: FieldErrors<WorkoutFormValues>) {
    const key = firstErrorKey(invalidErrors);
    if (key) {
      showError(key);
    }
  }

  async function onSubmit(values: WorkoutFormValues) {
    setServerError(null);
    try {
      const created = await create(buildCreateRequest(values));
      if (!created.templateId) {
        throw new Error('The create response carried no template id');
      }
      onCreated(created.templateId);
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'workoutsPage.drawer.errors.saveFailed'));
      if (namesTheNameField(error)) {
        setError('name', { type: 'server' });
      }
    }
  }

  // Client validation is the only message an invalid form shows; the first failed field names it.
  const clientErrorKey = firstErrorKey(errors);
  const clientError = clientErrorKey ? t(clientErrorKey) : null;
  const bannerError = clientError ?? serverError;
  const config = buildWodConfig(format, fields, scoring);
  const total = totalMinutes(format, config);

  return (
    <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workout-name">
            {t('workoutsPage.drawer.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="workout-name"
            {...register('name')}
            aria-invalid={Boolean(errors.name)}
            placeholder={t('workoutsPage.drawer.namePlaceholder')}
            className="h-10 text-copy"
          />
        </div>

        <WorkoutPresetCards setup={{ format, fields, scoring, restBetweenExercises }} onPick={pickPreset} />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workout-notes">{t('workoutsPage.drawer.notes')}</Label>
          <Textarea id="workout-notes" {...register('notes')} aria-invalid={Boolean(errors.notes)} rows={3} />
        </div>

        <WorkoutVisibilityControl value={visibility} onChange={(option) => setValue('visibility', option, { shouldDirty: true })} />

        <div className="flex flex-col gap-2">
          <span id="workout-format-label" className="text-copy font-semibold text-ink">
            {t('workoutsPage.drawer.format')} <span className="text-destructive">*</span>
          </span>
          <div role="group" aria-labelledby="workout-format-label" className="flex flex-wrap gap-2">
            {WORKOUT_FORMATS.map((option) => {
              const Icon = FORMAT_ICONS[option];
              const active = option === format;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickFormat(option)}
                  className={cn(
                    PICKER_PILL_CLASS,
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" style={{ color: FORMAT_COLORS[option] }} />
                  {t(FORMAT_NAME_KEYS[option])}
                </button>
              );
            })}
          </div>
          <p className="text-body text-muted-foreground">{t(`workoutsPage.drawer.formatHint.${format}`)}</p>
        </div>

        <WorkoutSetupFields
          format={format}
          fields={fields}
          scoring={scoring}
          restBetweenExercises={restBetweenExercises}
          invalid={isInvalid}
          onField={setField}
          onScoring={(next: WorkoutScoring) => setValue('scoring', next, { shouldDirty: true })}
          onRestBetweenExercises={(value) => {
            setValue('restBetweenExercises', value, { shouldDirty: true });
            clearErrors('restBetweenExercises');
          }}
        />
        {total !== undefined && (
          <p className="-mt-3 text-body text-muted-foreground">{t('workoutsPage.drawer.total', { minutes: total })}</p>
        )}
      </div>

      {bannerError && (
        <p role="alert" className="mx-6 mb-4 rounded-field border border-destructive/40 bg-destructive/10 px-3 py-2 text-body text-destructive">
          {bannerError}
        </p>
      )}

      <SheetFooter className="flex-row justify-end gap-2 border-t border-line p-6">
        <Button type="button" variant="outline" size="lg" className="font-semibold" disabled={pending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="lg" className="px-4 font-semibold" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('workoutsPage.drawer.create')}
        </Button>
      </SheetFooter>
    </form>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called with the new workout's id once it is saved; the page opens the editor for it. */
  onCreated: (templateId: string) => void;
}

/**
 * The New workout drawer: name, note, format, the chosen format's numbers and who can see it. Create saves an empty
 * workout (exercises come in the editor) and hands its id to `onCreated`. A failed save keeps the drawer open.
 */
export default function NewWorkoutDrawer({ open, onClose, onCreated }: Props) {
  const { t } = useTranslation();
  const createMutation = useCreateWorkout();

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !createMutation.isPending) {
          onClose();
        }
      }}
    >
      <SheetContent className="sm:w-drawer sm:max-w-none">
        <SheetHeader className="gap-1 border-b border-border p-6">
          <SheetTitle className="text-auth-title font-semibold">{t('workoutsPage.drawer.title')}</SheetTitle>
          <SheetDescription className="text-body">{t('workoutsPage.drawer.subtitle')}</SheetDescription>
        </SheetHeader>
        {/* Mounted only while the sheet is open, so every opening starts from an empty form. */}
        <NewWorkoutForm
          create={(request) => createMutation.mutateAsync(request)}
          pending={createMutation.isPending}
          onCancel={onClose}
          onCreated={onCreated}
        />
      </SheetContent>
    </Sheet>
  );
}
