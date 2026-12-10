import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { WorkoutFormat, type CreateWorkoutTemplateRequest, type WorkoutTemplateResponse } from '@/api/generated';
import {
  EMPTY_VALUES,
  FIELD_IDS,
  FORMAT_FIELDS,
  FORMAT_ICONS,
  FORMAT_NAME_KEYS,
  WORKOUT_FORMATS,
  buildCreateRequest,
  buildFormatConfig,
  fieldsForFormat,
  totalMinutes,
  workoutFormSchema,
  type WorkoutFormValues,
} from '@/components/training/workouts/workoutFormatModel';
import WorkoutVisibilityControl, { PICKER_PILL_CLASS } from '@/components/training/workouts/WorkoutVisibilityControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { FORMAT_COLORS } from '@/constants/training';
import { useCreateWorkout } from '@/hooks/useWorkoutsQueries';
import { getApiErrorMessage, getProblemBody } from '@/lib/api-errors';
import { cn } from '@/lib/utils';

const UNIT_KEYS = { min: 'workoutsPage.drawer.units.min', s: 'workoutsPage.drawer.units.s', none: null } as const;

/** The first message of a failed form field, translated. */
function firstError(errors: FieldErrors<WorkoutFormValues>, t: (key: string) => string): string | null {
  const fieldErrors = FIELD_IDS.map((id) => errors.fields?.[id]);
  for (const candidate of [errors.name, errors.notes, ...fieldErrors]) {
    if (candidate?.message) {
      return t(candidate.message);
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

type TabValue = 'details' | 'format';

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
  const [serverError, setServerError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabValue>('details');

  function pickFormat(next: WorkoutFormat) {
    setValue('format', next, { shouldDirty: true });
    setValue('fields', fieldsForFormat(next), { shouldDirty: true });
    clearErrors('fields');
    setServerError(null);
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
        setTab('details');
      }
    }
  }

  // Inactive tab panels unmount, so a failed field is revealed by switching to its tab (details first).
  function onInvalid(failed: FieldErrors<WorkoutFormValues>) {
    if (failed.name || failed.notes) {
      setTab('details');
    } else if (failed.fields) {
      setTab('format');
    }
  }

  // Client validation is the only message an invalid form shows; the first failed field names it.
  const clientError = firstError(errors, t);
  const bannerError = clientError ?? serverError;
  const config = buildFormatConfig(format, fields);
  const total = totalMinutes(format, config);

  return (
    <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} noValidate className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)} className="min-h-0 flex-1 gap-0">
        <TabsList variant="underline" aria-label={t('workoutsPage.drawer.tabsLabel')} className="mx-6 mt-4">
          <TabsTrigger variant="underline" value="details">
            {t('workoutsPage.drawer.tabDetails')}
          </TabsTrigger>
          <TabsTrigger variant="underline" value="format">
            {t('workoutsPage.drawer.tabFormat')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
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

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workout-notes">{t('workoutsPage.drawer.notes')}</Label>
          <Textarea id="workout-notes" {...register('notes')} aria-invalid={Boolean(errors.notes)} rows={3} />
        </div>

        <WorkoutVisibilityControl value={visibility} onChange={(option) => setValue('visibility', option, { shouldDirty: true })} />
        </TabsContent>

        <TabsContent value="format" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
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

        {FORMAT_FIELDS[format].length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {FORMAT_FIELDS[format].map((field) => {
              const unitKey = UNIT_KEYS[field.unit];
              const id = `workout-field-${field.id}`;
              return (
                <div key={field.id} className="flex flex-col gap-1.5">
                  <Label htmlFor={id}>
                    {t(`workoutsPage.drawer.fields.${field.id}`)} <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id={id}
                      {...register(`fields.${field.id}`)}
                      inputMode="numeric"
                      aria-invalid={Boolean(errors.fields?.[field.id])}
                      className={cn('h-10 text-copy', unitKey && 'pr-12')}
                    />
                    {unitKey && (
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body text-muted-foreground">
                        {t(unitKey)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {total !== undefined && (
          <p className="-mt-3 text-body text-muted-foreground">{t('workoutsPage.drawer.total', { minutes: total })}</p>
        )}

        </TabsContent>
      </Tabs>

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
