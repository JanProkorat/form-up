import type { PrimaryGoal, TrainingTemplateGoal } from '@/api/generated';
import { cn } from '@/lib/utils';
import { GOAL_STYLES, TRAINING_GOAL_STYLES } from '@/components/plan-templates/plan-template-tree';

/** Small coloured dot identifying a nutrition (PrimaryGoal) or training (TrainingTemplateGoal) goal. */
export default function GoalDot({ goal, className }: { goal: PrimaryGoal | TrainingTemplateGoal; className?: string }) {
  // The shared seven names carry the same colour in both maps, so the nutrition map answers first.
  const style = goal in GOAL_STYLES ? GOAL_STYLES[goal as PrimaryGoal] : TRAINING_GOAL_STYLES[goal as TrainingTemplateGoal];
  return <span className={cn('size-2 shrink-0 rounded-full', style.dotClass, className)} aria-hidden="true" />;
}
