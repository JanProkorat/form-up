import { useTranslation } from 'react-i18next';
import type { MuscleGroup } from '@/api/generated';
import { cn } from '@/lib/utils';

interface Props {
  muscle: MuscleGroup;
  /** Main muscles are filled in the training tint, also-worked ones are outlined and neutral. */
  main: boolean;
}

/** A muscle-group pill for the Body parts column and its legend. */
export default function MuscleChip({ muscle, main }: Props) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-meta font-semibold whitespace-nowrap',
        main ? 'bg-training-soft text-training-ink' : 'border border-line bg-background text-ink',
      )}
    >
      {t(`enums.muscleGroup.${muscle}`)}
    </span>
  );
}
