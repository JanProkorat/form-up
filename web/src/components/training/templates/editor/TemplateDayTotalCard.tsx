import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { MuscleGroup } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';

interface Props {
  minutes: number;
  sessions: number;
  blocks: number;
  exercises: number;
  mainMuscles: readonly MuscleGroup[];
  alsoMuscles: readonly MuscleGroup[];
  readOnly: boolean;
  onAddSession: () => void;
}

/** One lean card for the day: total minutes, sessions, blocks, exercises, muscle chips and "+ Add session". */
export default function TemplateDayTotalCard({ minutes, sessions, blocks, exercises, mainMuscles, alsoMuscles, readOnly, onAddSession }: Props) {
  const { t } = useTranslation();
  return (
    <div data-testid="day-total" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-card px-4 py-2.5 text-body text-ink">
      <span className="font-semibold">{t('trainingTemplates.editor.dayView.dayTotal')}</span>
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <span className="size-1.75 rounded-full bg-training" aria-hidden="true" />
        {t('trainingTemplates.editor.program.minutes', { count: minutes })}
      </span>
      <span>{t('trainingTemplates.editor.dayView.sessionCount', { count: sessions })}</span>
      <span>{t('trainingTemplates.editor.popover.blockCount', { count: blocks })}</span>
      <span>{t('trainingTemplates.editor.popover.exerciseCount', { count: exercises })}</span>
      {mainMuscles.length + alsoMuscles.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('sessionsPage.editor.summary.bodyParts')}>
          {mainMuscles.map((muscle) => (
            <li key={`main-${muscle}`}>
              <MuscleChip muscle={muscle} main />
            </li>
          ))}
          {alsoMuscles.map((muscle) => (
            <li key={`also-${muscle}`}>
              <MuscleChip muscle={muscle} main={false} />
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <button
          type="button"
          onClick={onAddSession}
          className="ml-auto inline-flex h-7.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-body font-medium whitespace-nowrap text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          {t('trainingTemplates.editor.sessionView.addSession')}
        </button>
      )}
    </div>
  );
}
