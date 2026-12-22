import { Check, Contrast } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import TrainingCard from '@/components/client-detail/training/TrainingCard';
import { buildNotes, type SessionNote } from '@/components/client-detail/training/notesModel';
import type { TrainingPlanState } from '@/components/client-detail/training/trainingPlanView';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const MOOD_SCALE = 5;

function NoteRow({ note: { entry, sessionName, date } }: { note: SessionNote }) {
  const { t, i18n } = useTranslation();
  const done = entry.status === 'Done';
  const { doneExerciseCount, totalExerciseCount, mood } = entry;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border py-2.5">
      <span className="w-20 shrink-0 text-body text-muted-foreground">
        {date &&
          new Intl.DateTimeFormat(i18n.language, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          }).format(date)}
      </span>
      <span className="w-32 shrink-0 truncate text-copy font-semibold text-ink">{sessionName}</span>
      <span className="w-32 shrink-0">
        <Badge variant={done ? 'success' : 'training'} className={cn('gap-1', done && 'rounded-full')}>
          {done ? (
            <Check className="size-3" aria-hidden="true" />
          ) : (
            <Contrast className="size-3" aria-hidden="true" />
          )}
          {done
            ? t('clientDetail.training.notes.done')
            : doneExerciseCount != null && totalExerciseCount != null
              ? t('clientDetail.training.notes.partly', { done: doneExerciseCount, total: totalExerciseCount })
              : t('clientDetail.training.notes.partlyUnknown')}
        </Badge>
      </span>
      <p className="min-w-40 flex-1 text-body text-ink">
        {/* React escapes the text itself; i18next must not escape it a second time. */}
        {t('clientDetail.training.notes.quote', { note: entry.notes, interpolation: { escapeValue: false } })}
      </p>
      {mood != null && (
        <span className="flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
          {t('clientDetail.training.notes.mood')}
          <span role="img" aria-label={t('clientDetail.training.notes.moodValue', { value: mood })} className="flex gap-1">
            {Array.from({ length: MOOD_SCALE }, (_, index) => (
              <span key={index} className={cn('size-2 rounded-full border', index < mood ? 'border-ink bg-ink' : 'border-muted-foreground')} />
            ))}
          </span>
        </span>
      )}
    </li>
  );
}

interface Props {
  firstName: string;
  detail: TrainingPlanState;
  onRetry: () => void;
}

/** What the client wrote after this plan's last sessions, always shown as plain text. */
export default function SessionNotesCard({ firstName, detail, onRetry }: Props) {
  const { t } = useTranslation();
  return (
    <TrainingCard
      title={t('clientDetail.training.notes.heading', { name: firstName })}
      subtitle={() => t('clientDetail.training.notes.subtitle')}
      detail={detail}
      onRetry={onRetry}
    >
      {(plan) => {
        const notes = buildNotes(plan);
        return notes.length === 0 ? (
          <p className="text-body text-muted-foreground">
            {t('clientDetail.training.notes.empty', { name: firstName })}
          </p>
        ) : (
          <ul className="flex flex-col">
            {notes.map((note) => (
              <NoteRow key={note.entry.sessionId} note={note} />
            ))}
          </ul>
        );
      }}
    </TrainingCard>
  );
}
