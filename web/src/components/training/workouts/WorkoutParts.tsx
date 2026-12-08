import { useTranslation } from 'react-i18next';
import { Globe, Lock, TriangleAlert } from 'lucide-react';
import type { WorkoutTemplateListItem } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { cn } from '@/lib/utils';

interface BodyPartChipsProps {
  workout: WorkoutTemplateListItem;
  /** How many chips show before the rest collapse into "+N". */
  limit?: number;
}

/** The workout's main muscles as training-tinted chips. */
export function BodyPartChips({ workout, limit = 4 }: BodyPartChipsProps) {
  const bodyParts = workout.bodyParts ?? [];
  const shown = bodyParts.slice(0, limit);
  const hidden = bodyParts.length - shown.length;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shown.map((muscle) => (
        <MuscleChip key={muscle} muscle={muscle} main />
      ))}
      {hidden > 0 && <span className="text-meta font-semibold text-muted-foreground">+{hidden}</span>}
    </div>
  );
}

/** The caller's own tags on a workout, in the neutral tag colour (a training tag is never a module colour). */
export function TagChips({ workout }: { workout: WorkoutTemplateListItem }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(workout.tags ?? []).map((tag) => (
        <span
          key={tag.id}
          className="inline-block max-w-full truncate rounded-md bg-tag-chip px-2 py-1 text-meta font-semibold text-tag-chip-foreground"
        >
          {tag.name}
        </span>
      ))}
    </div>
  );
}

/** The amber "Needs attention" pill of the workout and session lists. */
export function AttentionPill({ label, className }: { label: string; className?: string }) {
  return (
    <span
      data-testid="needs-attention"
      className={cn(
        'inline-flex h-6 w-fit items-center gap-1.25 rounded-full bg-caution-soft px-2.25 text-caption font-semibold text-caution-ink',
        className,
      )}
    >
      <TriangleAlert className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/** "Needs attention": an exercise change in the owner's workout that they have not handled yet. Nothing when there is none. */
export function NeedsAttentionPill({ workout, className }: { workout: WorkoutTemplateListItem; className?: string }) {
  const { t } = useTranslation();
  if (!workout.needsAttention) {
    return null;
  }
  return <AttentionPill label={t('workoutsPage.attention.pill')} className={className} />;
}

/** Where the workout lives: the caller's own library (lock) or another trainer's public one (globe). */
export function LibraryLabel({ workout, className }: { workout: WorkoutTemplateListItem; className?: string }) {
  return <LibraryBadge isPublic={!workout.isOwn} className={className} />;
}

/** Lock (my library) or globe (public) with its label; `iconOnly` keeps the label as a tooltip and for screen readers. */
export function LibraryBadge({
  isPublic,
  iconOnly = false,
  className,
}: {
  isPublic: boolean;
  iconOnly?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const Icon = isPublic ? Globe : Lock;
  const label = isPublic ? t('library.badge.publicLibrary') : t('library.badge.myLibrary');
  return (
    <span className={className} title={iconOnly ? label : undefined}>
      <Icon className="size-3.5" aria-hidden="true" />
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </span>
  );
}
