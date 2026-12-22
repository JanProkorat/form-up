import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import TrainingDayPicker from '@/components/training/plan-editor/TrainingDayPicker';
import { Button } from '@/components/ui/button';

/** A starting pick for the number of sessions the client wants a week. */
const SUGGESTED_DAYS: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 4, 5, 6] };

interface Props {
  clientFirstName: string;
  /** Sessions a week the client asked for in the onboarding. */
  wantedDays: number | undefined;
  onDone: (days: number[]) => void;
  onUseTemplate: () => void;
}

/** Asks for the training days of a plan that has neither days nor sessions yet. */
export default function BlankPlanCard({ clientFirstName, wantedDays, onDone, onUseTemplate }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [days, setDays] = useState<number[]>(() => SUGGESTED_DAYS[wantedDays ?? 0] ?? []);

  function toggle(day: number) {
    setDays((current) => (current.includes(day) ? current.filter((other) => other !== day) : [...current, day].sort((a, b) => a - b)));
  }

  return (
    <section
      aria-labelledby={titleId}
      data-testid="blank-plan-card"
      className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl border border-line bg-card p-6 text-center shadow-panel"
    >
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-xl bg-training-soft text-training">
        <CalendarDays className="size-5" />
      </span>
      <h2 id={titleId} className="font-display text-auth-title font-semibold text-ink">
        {t('clientTrainingEditor.blank.title', { name: clientFirstName })}
      </h2>
      <p className="text-copy text-muted-foreground">
        {t('clientTrainingEditor.blank.rest')}{' '}
        {wantedDays !== undefined && `${t('clientTrainingEditor.blank.wants', { name: clientFirstName, count: wantedDays })} `}
        {t('clientTrainingEditor.blank.later')}
      </p>
      <TrainingDayPicker labelledBy={titleId} selected={days} variant="pills" onToggle={toggle} />
      <button
        type="button"
        onClick={onUseTemplate}
        className="cursor-pointer rounded-xs text-body font-semibold text-ink underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {t('clientTrainingEditor.blank.template')}
      </button>
      <Button type="button" disabled={days.length === 0} onClick={() => onDone(days)}>
        {t('clientTrainingEditor.blank.done', { count: days.length })}
      </Button>
    </section>
  );
}
