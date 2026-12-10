import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Minus, Plus } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { MealKind, PrimaryGoal } from '@/api/nutrition-plan-templates';
import { useCreatePlanTemplate } from '@/hooks/usePlanTemplatesQueries';
import GoalDot from '@/components/plan-templates/GoalDot';
import {
  buildTemplateWeeks,
  DEFAULT_SLOTS,
  GOAL_ORDER,
  isSameTemplateSlot,
  MAX_MEAL_NAME_LENGTH,
  MAX_WEEKS,
  MEAL_SLOTS,
  MIN_WEEKS,
  type TemplateSlot,
} from '@/components/plan-templates/plan-template-tree';
import { MAX_MEALS_PER_DAY } from '@/components/plan-editor/plan-editor-types';
import { cn } from '@/lib/utils';

const DAYS_PER_WEEK = 7;
const DEFAULT_WEEKS = 4;
/** The time of day a new custom meal starts at. */
const DEFAULT_CUSTOM_KIND = MealKind.AfternoonSnack;

const slotLabelKey = (kind: MealKind) => MEAL_SLOTS.find((slot) => slot.kind === kind)?.labelKey ?? 'snack2';
const MAX_DAILY_KCAL = 20000;

const CHIP_CLASS =
  'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-body font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';
const CHIP_IDLE_CLASS = 'border-line bg-card text-ink hover:bg-muted';
const CHIP_ACTIVE_CLASS = 'border-ink bg-ink text-primary-foreground';

// react-hook-form also runs setValueAs on the default value, which can be a number.
function optionalKcal(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }
  return Number(value);
}

const formSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000),
  goal: z.enum(PrimaryGoal),
  weeks: z.number().int().min(MIN_WEEKS).max(MAX_WEEKS),
  slots: z.array(z.object({ kind: z.enum(MealKind), name: z.string().max(MAX_MEAL_NAME_LENGTH).optional() })),
  dailyKcal: z.number().int().min(1).max(MAX_DAILY_KCAL).optional(),
});

type FormValues = z.infer<typeof formSchema>;

type CustomError = 'blank' | 'duplicate' | 'full';

const CUSTOM_ERROR_KEY: Record<CustomError, string> = {
  blank: 'planTemplates.new.customBlank',
  duplicate: 'planTemplates.new.customDuplicate',
  full: 'planTemplates.new.customFull',
};

type TabValue = 'details' | 'structure';

interface FormProps {
  onClose: () => void;
  /** Set while the custom-meal input is open, so Escape closes only that input and not the whole sheet. */
  escapeGuard: MutableRefObject<boolean>;
}

function NewPlanTemplateForm({ onClose, escapeGuard }: FormProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const createMutation = useCreatePlanTemplate();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      description: '',
      goal: undefined,
      weeks: DEFAULT_WEEKS,
      slots: DEFAULT_SLOTS.map((slot) => ({ ...slot })),
      dailyKcal: undefined,
    },
  });
  const goal = watch('goal');
  const weeks = watch('weeks');
  const slots: TemplateSlot[] = watch('slots');
  const customChipRef = useRef<HTMLButtonElement>(null);
  const customNameRef = useRef<HTMLInputElement>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customKind, setCustomKind] = useState<MealKind>(DEFAULT_CUSTOM_KIND);
  const [customError, setCustomError] = useState<CustomError | null>(null);
  const [tab, setTab] = useState<TabValue>('details');
  const customSlots = slots.filter((slot) => slot.name !== undefined);

  useEffect(() => {
    escapeGuard.current = customOpen;
    return () => {
      escapeGuard.current = false;
    };
  }, [customOpen, escapeGuard]);

  useEffect(() => {
    if (customOpen) {
      customNameRef.current?.focus();
    }
  }, [customOpen]);

  function setSlots(next: TemplateSlot[]) {
    setValue('slots', next, { shouldValidate: true, shouldDirty: true });
  }

  function toggleMealKind(kind: MealKind) {
    const plain = (slot: TemplateSlot) => slot.kind === kind && slot.name === undefined;
    if (slots.some(plain)) {
      setSlots(slots.filter((slot) => !plain(slot)));
    } else if (slots.length < MAX_MEALS_PER_DAY) {
      setSlots([...slots, { kind }]);
    }
  }

  function closeCustom() {
    setCustomOpen(false);
    setCustomName('');
    setCustomKind(DEFAULT_CUSTOM_KIND);
    setCustomError(null);
    customChipRef.current?.focus();
  }

  function addCustom() {
    const name = customName.trim();
    if (name === '') {
      setCustomError('blank');
      return;
    }
    const candidate: TemplateSlot = { kind: customKind, name };
    if (slots.some((slot) => isSameTemplateSlot(slot, candidate))) {
      setCustomError('duplicate');
      return;
    }
    if (slots.length >= MAX_MEALS_PER_DAY) {
      setCustomError('full');
      return;
    }
    setSlots([...slots, candidate]);
    closeCustom();
  }

  function removeCustom(slot: TemplateSlot) {
    setSlots(slots.filter((item) => item !== slot));
  }

  function onCustomKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter') {
      // Enter adds the meal; it must not submit the surrounding form.
      event.preventDefault();
      addCustom();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeCustom();
    }
  }

  // The inactive panel unmounts, so the custom-meal input goes with it: reset its state (no focus call) so the Escape
  // guard is released and Escape closes the sheet again.
  function changeTab(next: TabValue) {
    if (next !== 'structure') {
      setCustomOpen(false);
      setCustomName('');
      setCustomKind(DEFAULT_CUSTOM_KIND);
      setCustomError(null);
    }
    setTab(next);
  }

  // A failed field is revealed by switching to its tab (details first).
  function onInvalid(failed: FieldErrors<FormValues>) {
    if (failed.name || failed.description || failed.goal) {
      changeTab('details');
    } else if (failed.dailyKcal || failed.slots || failed.weeks) {
      changeTab('structure');
    }
  }

  function onValid(values: FormValues) {
    const description = values.description.trim();
    createMutation.mutate(
      {
        name: values.name.trim(),
        description: description === '' ? undefined : description,
        goal: values.goal,
        globalSettings: values.dailyKcal === undefined ? undefined : { dailyKcal: values.dailyKcal },
        weeks: buildTemplateWeeks(values.weeks, values.slots),
      },
      {
        onSuccess: (created) => {
          onClose();
          navigate(`/plan-templates/${created.templateId}`);
        },
      },
    );
  }

  return (
    <>
      <form
        id="new-plan-template-form"
        onSubmit={handleSubmit(onValid, onInvalid)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Tabs value={tab} onValueChange={(value) => changeTab(value as TabValue)} className="min-h-0 flex-1 gap-0">
          <TabsList variant="underline" aria-label={t('planTemplates.new.tabsLabel')} className="mx-6 mt-4">
            <TabsTrigger variant="underline" value="details">
              {t('planTemplates.new.tabDetails')}
            </TabsTrigger>
            <TabsTrigger variant="underline" value="structure">
              {t('planTemplates.new.tabStructure')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="flex flex-col gap-6 overflow-y-auto px-6 py-6">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="plan-template-name">
            {t('planTemplates.new.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="plan-template-name"
            {...register('name')}
            aria-invalid={!!errors.name}
            placeholder={t('planTemplates.new.namePlaceholder')}
            className="h-10"
          />
          {errors.name && <p className="text-meta text-destructive">{t('planTemplates.new.nameInvalid')}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="plan-template-description">{t('planTemplates.new.description')}</Label>
          <Textarea
            id="plan-template-description"
            rows={3}
            {...register('description')}
            aria-invalid={!!errors.description}
            placeholder={t('planTemplates.new.descriptionPlaceholder')}
          />
          {errors.description && (
            <p className="text-meta text-destructive">{t('planTemplates.new.descriptionInvalid')}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span id="plan-template-goal-label" className="text-body font-medium text-foreground">
            {t('planTemplates.new.goal')} <span className="text-destructive">*</span>
          </span>
          <div role="radiogroup" aria-labelledby="plan-template-goal-label" className="flex flex-wrap gap-2">
            {GOAL_ORDER.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={goal === value}
                onClick={() => setValue('goal', value, { shouldValidate: true, shouldDirty: true })}
                className={cn(CHIP_CLASS, goal === value ? CHIP_ACTIVE_CLASS : CHIP_IDLE_CLASS)}
              >
                <GoalDot goal={value} />
                {t(`nutritionGoals.goal_${value}`)}
              </button>
            ))}
          </div>
          {errors.goal ? (
            <p className="text-meta text-destructive">{t('planTemplates.new.goalRequired')}</p>
          ) : (
            <p className="text-meta text-muted-foreground">{t('planTemplates.new.goalHint')}</p>
          )}
        </div>
          </TabsContent>

          <TabsContent value="structure" className="flex flex-col gap-6 overflow-y-auto px-6 py-6">
        <div className="flex flex-col gap-2">
          <span id="plan-template-weeks-label" className="text-body font-medium text-foreground">
            {t('planTemplates.new.weeks')} <span className="text-destructive">*</span>
          </span>
          <div className="flex items-center gap-3" role="group" aria-labelledby="plan-template-weeks-label">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t('planTemplates.new.weeksDecrease')}
              disabled={weeks <= MIN_WEEKS}
              onClick={() => setValue('weeks', weeks - 1, { shouldValidate: true, shouldDirty: true })}
            >
              <Minus className="size-4" aria-hidden="true" />
            </Button>
            <span
              className="min-w-10 text-center text-stat font-semibold text-ink"
              data-testid="plan-template-weeks-value"
              aria-live="polite"
            >
              {weeks}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t('planTemplates.new.weeksIncrease')}
              disabled={weeks >= MAX_WEEKS}
              onClick={() => setValue('weeks', weeks + 1, { shouldValidate: true, shouldDirty: true })}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
            <span className="text-body text-muted-foreground">
              {t('planTemplates.new.weeksSummary', { count: weeks, days: weeks * DAYS_PER_WEEK })}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span id="plan-template-meals-label" className="text-body font-medium text-foreground">
            {t('planTemplates.new.meals')}
          </span>
          <div role="group" aria-labelledby="plan-template-meals-label" className="flex flex-wrap gap-2">
            {MEAL_SLOTS.map((slot) => {
              const selected = slots.some((item) => item.kind === slot.kind && item.name === undefined);
              return (
                <button
                  key={slot.kind}
                  type="button"
                  aria-pressed={selected}
                  disabled={!selected && slots.length >= MAX_MEALS_PER_DAY}
                  onClick={() => toggleMealKind(slot.kind)}
                  className={cn(CHIP_CLASS, selected ? CHIP_ACTIVE_CLASS : CHIP_IDLE_CLASS)}
                >
                  {selected && <Check className="size-3.5" aria-hidden="true" />}
                  {t(`planTemplates.slots.${slot.labelKey}`)}
                </button>
              );
            })}
            {customSlots.map((slot) => (
              <button
                key={`${slot.kind}:${slot.name}`}
                type="button"
                aria-pressed
                title={t(`planTemplates.slots.${slotLabelKey(slot.kind)}`)}
                onClick={() => removeCustom(slot)}
                className={cn(CHIP_CLASS, CHIP_ACTIVE_CLASS)}
              >
                <Check className="size-3.5" aria-hidden="true" />
                {slot.name}
              </button>
            ))}
            <button
              ref={customChipRef}
              type="button"
              aria-expanded={customOpen}
              onClick={() => (customOpen ? closeCustom() : setCustomOpen(true))}
              className={cn(CHIP_CLASS, CHIP_IDLE_CLASS)}
            >
              {t('planTemplates.new.customChip')}
            </button>
          </div>
          {customOpen && (
            <div className="flex flex-wrap items-start gap-2" role="group" aria-label={t('planTemplates.new.customChip')}>
              <div className="flex min-w-48 flex-1 flex-col gap-1">
                <Label htmlFor="plan-template-custom-name" className="sr-only">
                  {t('planTemplates.new.customName')}
                </Label>
                <Input
                  id="plan-template-custom-name"
                  ref={customNameRef}
                  value={customName}
                  maxLength={MAX_MEAL_NAME_LENGTH}
                  placeholder={t('planTemplates.new.customNamePlaceholder')}
                  aria-invalid={customError !== null}
                  aria-describedby={customError ? 'plan-template-custom-error' : undefined}
                  onChange={(event) => {
                    setCustomName(event.target.value);
                    setCustomError(null);
                  }}
                  onKeyDown={onCustomKeyDown}
                  className="h-10"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="plan-template-custom-time" className="sr-only">
                  {t('planTemplates.new.customTime')}
                </Label>
                <select
                  id="plan-template-custom-time"
                  value={customKind}
                  onChange={(event) => {
                    setCustomKind(event.target.value as MealKind);
                    setCustomError(null);
                  }}
                  onKeyDown={onCustomKeyDown}
                  className="h-10 rounded-md border border-line bg-card px-3 text-body text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {MEAL_SLOTS.map((slot) => (
                    <option key={slot.kind} value={slot.kind}>
                      {t(`planTemplates.slots.${slot.labelKey}`)}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="button" variant="outline" className="h-10" onClick={addCustom}>
                {t('planTemplates.new.customAdd')}
              </Button>
              <Button type="button" variant="ghost" className="h-10" onClick={closeCustom}>
                {t('planTemplates.new.customCancel')}
              </Button>
              {customError && (
                <p id="plan-template-custom-error" role="alert" className="basis-full text-meta text-destructive">
                  {t(CUSTOM_ERROR_KEY[customError], { count: MAX_MEALS_PER_DAY })}
                </p>
              )}
            </div>
          )}
          <p className="text-meta text-muted-foreground">{t('planTemplates.new.mealsHint')}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="plan-template-kcal">
            {t('planTemplates.new.dailyKcal')}{' '}
            <span className="font-normal text-muted-foreground">{t('planTemplates.new.optional')}</span>
          </Label>
          <div className="relative w-56">
            <Input
              id="plan-template-kcal"
              type="text"
              inputMode="numeric"
              {...register('dailyKcal', { setValueAs: optionalKcal })}
              aria-invalid={!!errors.dailyKcal}
              className="h-10 pr-12"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body text-muted-foreground">
              {t('planTemplates.new.kcalUnit')}
            </span>
          </div>
          {errors.dailyKcal && <p className="text-meta text-destructive">{t('planTemplates.new.kcalInvalid')}</p>}
        </div>
          </TabsContent>
        </Tabs>
      </form>

      <SheetFooter className="flex-row justify-end gap-2 border-t border-border p-6">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="new-plan-template-form" disabled={createMutation.isPending}>
          {t('planTemplates.new.submit')}
        </Button>
      </SheetFooter>
    </>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Right-hand drawer that sets a new plan template's frame (name, goal, length, meal slots) and opens the editor. */
export default function NewPlanTemplateSheet({ open, onOpenChange }: Props) {
  const { t } = useTranslation();
  const escapeGuard = useRef(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="sm:w-drawer sm:max-w-none"
        onEscapeKeyDown={(event) => {
          if (escapeGuard.current) {
            event.preventDefault();
          }
        }}
      >
        <SheetHeader className="gap-1 border-b border-border p-6">
          <SheetTitle className="text-panel-title font-bold">{t('planTemplates.new.title')}</SheetTitle>
          <SheetDescription className="text-body">{t('planTemplates.new.subtitle')}</SheetDescription>
        </SheetHeader>
        <NewPlanTemplateForm onClose={() => onOpenChange(false)} escapeGuard={escapeGuard} />
      </SheetContent>
    </Sheet>
  );
}
