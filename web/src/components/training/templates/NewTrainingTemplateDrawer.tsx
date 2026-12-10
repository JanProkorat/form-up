import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Info, Loader2, Minus, Plus } from 'lucide-react';
import {
  ExerciseDifficulty,
  TrainingTemplateGoal,
  type CreateTrainingPlanTemplateRequest,
  type TrainingPlanTemplateSummaryDto,
} from '@/api/generated';
import GoalDot from '@/components/plan-templates/GoalDot';
import { TRAINING_GOAL_ORDER } from '@/components/plan-templates/plan-template-tree';
import { PICKER_PILL_CLASS } from '@/components/training/workouts/WorkoutVisibilityControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useCreateTrainingTemplate } from '@/hooks/useTrainingTemplatesQueries';
import { getApiErrorMessage } from '@/lib/api-errors';
import { cn } from '@/lib/utils';

const NAME_MAX = 200;
const DESCRIPTION_MAX = 2000;
const MIN_WEEKS = 1;
const MAX_WEEKS = 52;
const DEFAULT_WEEKS = 8;
const DAYS_PER_WEEK = 7;
/** Weekdays as the server numbers them: 1 = Monday ... 7 = Sunday. */
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

const templateFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'trainingTemplates.new.validation.nameRequired')
    .max(NAME_MAX, 'trainingTemplates.new.validation.nameTooLong'),
  description: z.string().trim().max(DESCRIPTION_MAX, 'trainingTemplates.new.validation.descriptionTooLong'),
  goal: z.enum(TrainingTemplateGoal, 'trainingTemplates.new.validation.goalRequired'),
  weeks: z.number().int().min(MIN_WEEKS).max(MAX_WEEKS),
  trainingDays: z.array(z.number().int().min(1).max(DAYS_PER_WEEK)),
  level: z.enum(ExerciseDifficulty),
});

type TemplateFormValues = z.infer<typeof templateFormSchema>;

function buildCreateRequest(values: TemplateFormValues): CreateTrainingPlanTemplateRequest {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    description: description === '' ? undefined : description,
    goal: values.goal,
    difficulty: values.level,
    weekCount: values.weeks,
    trainingDays: values.trainingDays.length > 0 ? [...values.trainingDays].sort((a, b) => a - b) : undefined,
  };
}

type TabValue = 'details' | 'structure';

interface FormProps {
  create: (request: CreateTrainingPlanTemplateRequest) => Promise<TrainingPlanTemplateSummaryDto>;
  pending: boolean;
  onCancel: () => void;
  onCreated: (templateId: string) => void;
}

function NewTrainingTemplateForm({ create, pending, onCancel, onCreated }: FormProps) {
  const { t } = useTranslation();
  const form = useForm<TemplateFormValues>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: {
      name: '',
      description: '',
      goal: undefined,
      weeks: DEFAULT_WEEKS,
      trainingDays: [],
      level: ExerciseDifficulty.Beginner,
    },
  });
  const { register, setValue, control } = form;
  const errors = form.formState.errors;
  const goal = useWatch({ control, name: 'goal' });
  const weeks = useWatch({ control, name: 'weeks' });
  const trainingDays = useWatch({ control, name: 'trainingDays' });
  const level = useWatch({ control, name: 'level' });
  const [serverError, setServerError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabValue>('details');

  async function onSubmit(values: TemplateFormValues) {
    setServerError(null);
    try {
      const created = await create(buildCreateRequest(values));
      if (!created.templateId) {
        throw new Error('The create response carried no template id');
      }
      onCreated(created.templateId);
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'trainingTemplates.new.errors.saveFailed'));
    }
  }

  function toggleDay(day: number) {
    const next = trainingDays.includes(day) ? trainingDays.filter((item) => item !== day) : [...trainingDays, day];
    setValue('trainingDays', next, { shouldDirty: true });
  }

  // Inactive tab panels unmount; name, description and goal (the only fields that can fail) all live on Details.
  function onInvalid() {
    setTab('details');
  }

  // The name error shows under the field; the description error (and server failures) go to the banner.
  const nameMessage = errors.name?.message;
  const descriptionMessage = errors.description?.message;
  const bannerError = descriptionMessage ? t(descriptionMessage) : serverError;

  return (
    <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} noValidate className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)} className="min-h-0 flex-1 gap-0">
        <TabsList variant="underline" aria-label={t('trainingTemplates.new.tabsLabel')} className="mx-6 mt-4">
          <TabsTrigger variant="underline" value="details">
            {t('trainingTemplates.new.tabDetails')}
          </TabsTrigger>
          <TabsTrigger variant="underline" value="structure">
            {t('trainingTemplates.new.tabStructure')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="training-template-name">
            {t('trainingTemplates.new.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="training-template-name"
            {...register('name')}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={nameMessage ? 'training-template-name-error' : undefined}
            placeholder={t('trainingTemplates.new.namePlaceholder')}
            className="h-10 text-copy"
          />
          {nameMessage ? (
            <p id="training-template-name-error" className="text-body text-destructive">
              {t(nameMessage)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="training-template-description">{t('trainingTemplates.new.description')}</Label>
          <Textarea
            id="training-template-description"
            {...register('description')}
            aria-invalid={Boolean(errors.description)}
            placeholder={t('trainingTemplates.new.descriptionPlaceholder')}
            rows={3}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span id="training-template-goal-label" className="text-copy font-semibold text-ink">
            {t('trainingTemplates.new.goal')} <span className="text-destructive">*</span>
          </span>
          <div role="radiogroup" aria-labelledby="training-template-goal-label" className="flex flex-wrap gap-2">
            {TRAINING_GOAL_ORDER.map((value) => {
              const active = goal === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setValue('goal', value, { shouldValidate: true, shouldDirty: true })}
                  className={cn(
                    PICKER_PILL_CLASS,
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  <GoalDot goal={value} />
                  {t(`trainingTemplates.goals.goal_${value}`)}
                </button>
              );
            })}
          </div>
          {errors.goal ? (
            <p className="text-body text-destructive">
              {t('trainingTemplates.new.goalRequired')}
            </p>
          ) : (
            <p className="text-body text-muted-foreground">{t('trainingTemplates.new.goalHint')}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span id="training-template-level-label" className="text-copy font-semibold text-ink">
            {t('trainingTemplates.new.level')}
          </span>
          <div role="group" aria-labelledby="training-template-level-label" className="flex flex-wrap gap-2">
            {Object.values(ExerciseDifficulty).map((option) => {
              const active = option === level;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setValue('level', option, { shouldDirty: true })}
                  className={cn(
                    PICKER_PILL_CLASS,
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  {active && <Check className="size-3.5" aria-hidden="true" />}
                  {t(`enums.difficulty.${option}`)}
                </button>
              );
            })}
          </div>
        </div>
        </TabsContent>

        <TabsContent value="structure" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-2">
          <span id="training-template-weeks-label" className="text-copy font-semibold text-ink">
            {t('trainingTemplates.new.weeks')} <span className="text-destructive">*</span>
          </span>
          <div className="flex items-center gap-3" role="group" aria-labelledby="training-template-weeks-label">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t('trainingTemplates.new.weeksDecrease')}
              disabled={weeks <= MIN_WEEKS}
              onClick={() => setValue('weeks', weeks - 1, { shouldDirty: true })}
            >
              <Minus className="size-4" aria-hidden="true" />
            </Button>
            <span className="min-w-10 text-center text-stat font-semibold text-ink" aria-live="polite">
              {weeks}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t('trainingTemplates.new.weeksIncrease')}
              disabled={weeks >= MAX_WEEKS}
              onClick={() => setValue('weeks', weeks + 1, { shouldDirty: true })}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
            <span className="text-body text-muted-foreground">
              {t('trainingTemplates.new.weeksSummary', { count: weeks, days: weeks * DAYS_PER_WEEK })}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span id="training-template-days-label" className="text-copy font-semibold text-ink">
            {t('trainingTemplates.new.trainingDays')}
          </span>
          <div role="group" aria-labelledby="training-template-days-label" className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const active = trainingDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    PICKER_PILL_CLASS,
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  {t(`trainingTemplates.new.days.${day}`)}
                </button>
              );
            })}
          </div>
          <p className="text-body text-muted-foreground">{t('trainingTemplates.new.trainingDaysHint')}</p>
        </div>

        <div className="flex gap-2.5 rounded-xl bg-sunken px-3.5 py-3 text-body leading-snug text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-training" aria-hidden="true" />
          <p>{t('trainingTemplates.new.editorHint')}</p>
        </div>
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
          {t('trainingTemplates.new.create')}
        </Button>
      </SheetFooter>
    </form>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called with the new template's id once it is saved; the caller opens the editor for it. */
  onCreated: (templateId: string) => void;
}

/**
 * The New training template drawer: name, description, goal, length, training days and level. Create saves a template
 * of empty weeks (sessions come in the editor) and hands its id to `onCreated`. A failed save keeps the drawer open.
 */
export default function NewTrainingTemplateDrawer({ open, onClose, onCreated }: Props) {
  const { t } = useTranslation();
  const createMutation = useCreateTrainingTemplate();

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
          <SheetTitle className="text-auth-title font-semibold">{t('trainingTemplates.new.title')}</SheetTitle>
          <SheetDescription className="text-body">{t('trainingTemplates.new.subtitle')}</SheetDescription>
        </SheetHeader>
        {/* Mounted only while the sheet is open, so every opening starts from an empty form. */}
        <NewTrainingTemplateForm
          create={(request) => createMutation.mutateAsync(request)}
          pending={createMutation.isPending}
          onCancel={onClose}
          onCreated={onCreated}
        />
      </SheetContent>
    </Sheet>
  );
}
