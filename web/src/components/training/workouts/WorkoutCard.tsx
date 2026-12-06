import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { WorkoutFormat, type WorkoutTemplateListItem } from '@/api/generated';
import { BodyPartChips, LibraryLabel, NeedsAttentionPill, TagChips } from '@/components/training/workouts/WorkoutParts';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { FORMAT_ICONS, workoutMeta } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';

interface Props {
  workout: WorkoutTemplateListItem;
  /** Asks to delete this workout; only offered on the caller's own. */
  onDelete: (workout: WorkoutTemplateListItem) => void;
}

/** One workout of the library as a card. Another trainer's public workout shows its owner and has no delete. */
export default function WorkoutCard({ workout, onDelete }: Props) {
  const { t } = useTranslation();
  const format = workout.format ?? WorkoutFormat.Standard;
  const FormatIcon = FORMAT_ICONS[format];
  const name = workout.name ?? '';
  const hasTags = (workout.tags ?? []).length > 0;

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card transition-shadow focus-within:ring-3 focus-within:ring-ring/50 hover:shadow-panel">
      <div
        className="relative flex h-24 items-center justify-center"
        style={{ background: FORMAT_BG_COLORS[format], color: FORMAT_COLORS[format] }}
      >
        <FormatIcon className="size-9 opacity-60" aria-hidden="true" />
        {/* Clears the delete button on the right; the pill wraps under the label on a narrow card. */}
        <div className="absolute top-2.5 right-12 left-2.5 flex flex-wrap items-center gap-1.5">
          <LibraryLabel
            workout={workout}
            className="inline-flex h-6 items-center gap-1.25 rounded-full bg-ink/60 px-2.25 text-caption font-semibold text-on-dark"
          />
          <NeedsAttentionPill workout={workout} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3.5 pt-3 pb-3.5">
        <Link
          to={`/workouts/${workout.templateId}`}
          title={name}
          className="truncate text-copy font-bold text-ink outline-none after:absolute after:inset-0 after:content-['']"
        >
          {name}
        </Link>
        <span className="text-body text-muted-foreground">{workoutMeta(workout, t)}</span>
        {!workout.isOwn && workout.ownerName && (
          <span className="truncate text-body text-muted-foreground">
            {t('workoutsPage.card.by', { name: workout.ownerName })}
          </span>
        )}
        <BodyPartChips workout={workout} />
        <div className="flex">
          <WorkoutFormatChip workout={workout} />
        </div>
        {hasTags && (
          <div className="border-t border-line pt-2">
            <TagChips workout={workout} />
          </div>
        )}
      </div>

      {workout.isOwn && (
        <button
          type="button"
          aria-label={t('workoutsPage.delete.button', { name })}
          title={t('workoutsPage.delete.button', { name })}
          onClick={() => onDelete(workout)}
          className="absolute top-2.5 right-2.5 z-10 flex size-7 cursor-pointer items-center justify-center rounded-full bg-card/90 text-ink outline-none hover:bg-card hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
