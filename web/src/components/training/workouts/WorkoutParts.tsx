import { useTranslation } from 'react-i18next';
import { Globe, Lock } from 'lucide-react';
import type { WorkoutTemplateListItem } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';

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

/** Where the workout lives: the caller's own library (lock) or another trainer's public one (globe). */
export function LibraryLabel({ workout, className }: { workout: WorkoutTemplateListItem; className?: string }) {
  const { t } = useTranslation();
  const Icon = workout.isOwn ? Lock : Globe;
  return (
    <span className={className}>
      <Icon className="size-3.5" aria-hidden="true" />
      {workout.isOwn ? t('library.badge.myLibrary') : t('library.badge.publicLibrary')}
    </span>
  );
}
