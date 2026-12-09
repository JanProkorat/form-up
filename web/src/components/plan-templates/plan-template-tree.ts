import {
  MealKind,
  PrimaryGoal,
  type NutritionPlanTemplateWeekRequest,
} from '@/api/nutrition-plan-templates';
import { TrainingTemplateGoal } from '@/api/generated';
import { compareSlots, normalizeMealName, type SlotRef } from '@/components/plan-editor/plan-editor-ops';

/** Days in a template week, Monday (1) to Sunday (7). */
const DAYS_PER_WEEK = 7;

export interface MealSlot {
  kind: MealKind;
  /** i18n key under `planTemplates.slots`. */
  labelKey: string;
}

/** The seven meal-slot chips, in the order the New template board shows them. */
export const MEAL_SLOTS: readonly MealSlot[] = [
  { kind: MealKind.Breakfast, labelKey: 'breakfast' },
  { kind: MealKind.MorningSnack, labelKey: 'snack' },
  { kind: MealKind.Lunch, labelKey: 'lunch' },
  { kind: MealKind.Dinner, labelKey: 'dinner' },
  { kind: MealKind.AfternoonSnack, labelKey: 'snack2' },
  { kind: MealKind.PreWorkout, labelKey: 'preWorkout' },
  { kind: MealKind.PostWorkout, labelKey: 'postWorkout' },
];

/** One meal row a new template starts with: a kind and, for a custom meal, its name. */
export interface TemplateSlot {
  kind: MealKind;
  name?: string;
}

/** Longest custom meal name the API accepts. */
export const MAX_MEAL_NAME_LENGTH = 40;

export const DEFAULT_MEAL_KINDS: readonly MealKind[] = [
  MealKind.Breakfast,
  MealKind.MorningSnack,
  MealKind.Lunch,
  MealKind.Dinner,
];

/** The slots a new template starts with: the plain default kinds. */
export const DEFAULT_SLOTS: readonly TemplateSlot[] = DEFAULT_MEAL_KINDS.map((kind) => ({ kind }));

/** True when both slots are the same kind with the same name, ignoring case and surrounding spaces. */
export function isSameTemplateSlot(left: TemplateSlot, right: TemplateSlot): boolean {
  return (
    left.kind === right.kind &&
    (normalizeMealName(left.name) ?? '').toLocaleLowerCase() === (normalizeMealName(right.name) ?? '').toLocaleLowerCase()
  );
}

export const MIN_WEEKS = 1;
export const MAX_WEEKS = 52;

/**
 * Builds the empty week tree sent on create: `weekCount` weeks of 7 days, each holding one empty meal per
 * chosen slot in day order (chronological kind, plain before named, then by name).
 */
export function buildTemplateWeeks(weekCount: number, slots: readonly TemplateSlot[]): NutritionPlanTemplateWeekRequest[] {
  const ordered = slots
    .map((slot): SlotRef => ({ kind: slot.kind, name: normalizeMealName(slot.name) }))
    .sort(compareSlots);
  return Array.from({ length: weekCount }, (_, weekIndex) => ({
    weekNumber: weekIndex + 1,
    days: Array.from({ length: DAYS_PER_WEEK }, (_, dayIndex) => ({
      dayOfWeek: dayIndex + 1,
      meals: ordered.map((slot, mealIndex) => ({
        kind: slot.kind,
        ...(slot.name === null ? {} : { name: slot.name }),
        order: mealIndex + 1,
        foods: [],
        recipes: [],
      })),
    })),
  }));
}

interface GoalStyle {
  /** Tailwind background class of the goal's colour dot. */
  dotClass: string;
}

/** Goal dot colours: existing macro/brand tokens, matching the Plan templates boards. */
export const GOAL_STYLES: Record<PrimaryGoal, GoalStyle> = {
  [PrimaryGoal.LoseFat]: { dotClass: 'bg-training' },
  [PrimaryGoal.GainMuscle]: { dotClass: 'bg-macro-protein' },
  [PrimaryGoal.Maintain]: { dotClass: 'bg-nutrition' },
  [PrimaryGoal.Performance]: { dotClass: 'bg-macro-carbs' },
  [PrimaryGoal.Recomposition]: { dotClass: 'bg-macro-fat' },
  [PrimaryGoal.Fitness]: { dotClass: 'bg-macro-fibre' },
  [PrimaryGoal.Health]: { dotClass: 'bg-nutrition-bright' },
};

/** All seven goals, board order first. */
export const GOAL_ORDER: readonly PrimaryGoal[] = [
  PrimaryGoal.LoseFat,
  PrimaryGoal.GainMuscle,
  PrimaryGoal.Maintain,
  PrimaryGoal.Performance,
  PrimaryGoal.Recomposition,
  PrimaryGoal.Fitness,
  PrimaryGoal.Health,
];

/** Goal dot colours for training templates: the shared seven match nutrition, the three new ones use ink/status tokens. */
export const TRAINING_GOAL_STYLES: Record<TrainingTemplateGoal, GoalStyle> = {
  [TrainingTemplateGoal.LoseFat]: { dotClass: 'bg-training' },
  [TrainingTemplateGoal.GainMuscle]: { dotClass: 'bg-macro-protein' },
  [TrainingTemplateGoal.Maintain]: { dotClass: 'bg-nutrition' },
  [TrainingTemplateGoal.Performance]: { dotClass: 'bg-macro-carbs' },
  [TrainingTemplateGoal.Recomposition]: { dotClass: 'bg-macro-fat' },
  [TrainingTemplateGoal.Fitness]: { dotClass: 'bg-macro-fibre' },
  [TrainingTemplateGoal.Health]: { dotClass: 'bg-nutrition-bright' },
  [TrainingTemplateGoal.Strength]: { dotClass: 'bg-goal-strength' },
  [TrainingTemplateGoal.Endurance]: { dotClass: 'bg-goal-endurance' },
  [TrainingTemplateGoal.Mobility]: { dotClass: 'bg-goal-mobility' },
};

/** All ten training goals: the shared seven in nutrition order, then the training-only three. */
export const TRAINING_GOAL_ORDER: readonly TrainingTemplateGoal[] = [
  TrainingTemplateGoal.LoseFat,
  TrainingTemplateGoal.GainMuscle,
  TrainingTemplateGoal.Maintain,
  TrainingTemplateGoal.Performance,
  TrainingTemplateGoal.Recomposition,
  TrainingTemplateGoal.Fitness,
  TrainingTemplateGoal.Health,
  TrainingTemplateGoal.Strength,
  TrainingTemplateGoal.Endurance,
  TrainingTemplateGoal.Mobility,
];
