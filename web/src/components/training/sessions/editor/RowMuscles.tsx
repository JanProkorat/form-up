import { useTranslation } from 'react-i18next';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import type { MuscleSet } from '@/components/training/sessions/editor/sessionEditorModel';
import { cn } from '@/lib/utils';

/** One exercise's body parts as chips: main ones filled, the also-worked ones outlined. Nothing when there are none. */
export default function RowMuscles({ muscles, className }: { muscles: MuscleSet; className?: string }) {
  const { t } = useTranslation();
  const also = muscles.also.filter((muscle) => !muscles.main.includes(muscle));
  if (muscles.main.length + also.length === 0) {
    return null;
  }
  return (
    <ul data-testid="block-row-muscles" aria-label={t('sessionsPage.editor.summary.bodyParts')} className={cn('flex flex-wrap gap-1', className)}>
      {muscles.main.map((muscle) => (
        <li key={`main-${muscle}`}>
          <MuscleChip muscle={muscle} main />
        </li>
      ))}
      {also.map((muscle) => (
        <li key={`also-${muscle}`}>
          <MuscleChip muscle={muscle} main={false} />
        </li>
      ))}
    </ul>
  );
}
