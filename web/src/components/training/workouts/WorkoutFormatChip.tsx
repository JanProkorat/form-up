import { useTranslation } from 'react-i18next';
import { WorkoutFormat, type WorkoutTemplateListItem } from '@/api/generated';
import { FORMAT_ICONS, formatSummary } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';

interface Props {
  workout: Pick<WorkoutTemplateListItem, 'format' | 'formatConfig'>;
}

/** The workout's format as a pill in the format's own colour and icon, with its headline number ("AMRAP · 12 min"). */
export default function WorkoutFormatChip({ workout }: Props) {
  const { t } = useTranslation();
  const format = workout.format ?? WorkoutFormat.Standard;
  const Icon = FORMAT_ICONS[format];
  return (
    <span
      className="inline-flex h-5.5 items-center gap-1 rounded-full px-1.75 text-caption font-bold whitespace-nowrap"
      style={{ background: FORMAT_BG_COLORS[format], color: FORMAT_COLORS[format] }}
    >
      <Icon className="size-3" aria-hidden="true" />
      {formatSummary(workout, t)}
    </span>
  );
}
