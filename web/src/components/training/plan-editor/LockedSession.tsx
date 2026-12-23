/** A locked session, read-only: what was planned next to what the client did. */
import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Circle, Flag, Lock, MessageSquare, StickyNote, X } from 'lucide-react';
import type { SessionExecutionDto, SessionExerciseCopyDto, TrainingSession, WodResult } from '@/api/generated';
import {
  sessionResult,
  setFigure,
  setMeasure,
  weightFigure,
  type BlockResult,
  type ExerciseResult,
} from '@/components/training/plan-editor/sessionResults';
import { StatusBadge, StatusChip } from '@/components/training/plan-editor/PlanMarks';
import type { SessionFacts } from '@/components/training/plan-editor/trainingLocks';
import RowMuscles from '@/components/training/sessions/editor/RowMuscles';
import { blockLetter, type MuscleSet } from '@/components/training/sessions/editor/sessionEditorModel';
import { useExerciseMuscles } from '@/components/training/sessions/editor/useSessionBodyParts';
import { sessionMinutes } from '@/components/training/templates/editor/templateEditorModel';
import { draftFromSession } from '@/components/training/templates/editor/templateSessionAdapter';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { Button } from '@/components/ui/button';
import { useFinishClientSession } from '@/hooks/useFinishClientSession';
import { cn } from '@/lib/utils';

export interface LockedSessionProps {
  planId: string;
  session: TrainingSession;
  facts: SessionFacts;
  clientFirstName: string;
}

const MOODS = [1, 2, 3, 4, 5];
/** A client's plan keeps no exercise copies: muscles come from the library. */
const NO_COPIES: SessionExerciseCopyDto[] = [];
/** Widths shared by the Day view's column headings and its rows. */
const PLANNED_COLUMN = 'w-36 shrink-0';
const DONE_COLUMN = 'w-52 shrink-0';

function useFigures() {
  const { t } = useTranslation();
  const unit = (measure: string) => t(`trainingTemplates.editor.popover.edit.unit.${measure}`);
  const weight = (value: string | undefined) => (value === undefined ? undefined : `${value} ${unit('weightKg')}`);

  return {
    planned(exercise: ExerciseResult): string {
      const measure = setMeasure(exercise.planned);
      const figures = exercise.planned.map((set) => setFigure(set, measure));
      const reps = new Set(figures).size === 1 ? `${figures.length} × ${figures[0]}` : figures.join(' · ');
      const unitText = measure === 'reps' ? '' : ` ${unit(measure)}`;
      return [figures.length > 0 ? `${reps}${unitText}` : undefined, weight(weightFigure(exercise.planned.map((set) => set.weightKg)))]
        .filter(Boolean)
        .join(' · ');
    },
    logged(exercise: ExerciseResult) {
      const actual = exercise.logged.map(({ set, asPlanned }) => ({
        reps: set.actualReps,
        durationSeconds: set.actualDurationSeconds,
        distanceMeters: set.actualDistanceMeters,
        asPlanned,
      }));
      const measure = setMeasure(exercise.planned.length > 0 ? exercise.planned : actual);
      return {
        sets: actual.map((set) => ({ figure: setFigure(set, measure), asPlanned: set.asPlanned })),
        weight: weight(weightFigure(exercise.logged.map(({ set }) => set.actualWeightKg))),
      };
    },
  };
}

function useScore() {
  const { t } = useTranslation();
  return (score: WodResult): string | undefined => {
    const parts: string[] = [];
    if (score.roundsCompleted != null) {
      parts.push(t('clientTrainingEditor.results.rounds', { count: score.roundsCompleted }));
      if (score.extraReps) {
        parts[0] = `${parts[0]} + ${t('clientTrainingEditor.results.extraReps', { count: score.extraReps })}`;
      }
    }
    if (score.totalTimeSeconds != null) {
      parts.push(`${Math.floor(score.totalTimeSeconds / 60)}:${String(score.totalTimeSeconds % 60).padStart(2, '0')}`);
    }
    if (score.failedRounds) {
      parts.push(t('clientTrainingEditor.results.failedRounds', { count: score.failedRounds }));
    }
    if (score.repsByRound?.length) {
      parts.push(score.repsByRound.join(' · '));
    }
    return parts.length > 0 ? parts.join(' · ') : undefined;
  };
}

/** The exercise count, minutes, time and mood of what was recorded. */
export function SessionSummary({ session, facts }: Pick<LockedSessionProps, 'session' | 'facts'>) {
  const { t, i18n } = useTranslation();
  const execution: SessionExecutionDto | undefined = facts.execution;
  const result = sessionResult(session, execution);
  const planned = sessionMinutes(session);
  const completedAt = execution?.completedAt;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body text-muted-foreground">
      {facts.status && facts.status !== 'missed' && (
        <StatusChip status={facts.status} label={t('clientTrainingEditor.results.exercisesDone', { done: result.done, count: result.total })} />
      )}
      {facts.status === 'missed' && <StatusChip status="missed" label={t('clientTrainingEditor.status.missed')} />}
      <span>
        {execution?.durationMinutes != null && planned > 0
          ? t('clientTrainingEditor.results.minutesDone', { done: execution.durationMinutes, planned })
          : t('trainingTemplates.editor.program.minutes', { count: execution?.durationMinutes ?? planned })}
      </span>
      {completedAt && <span>{new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(new Date(completedAt))}</span>}
      {execution?.mood != null && (
        <span className="flex items-center gap-1.5">
          {t('clientTrainingEditor.results.mood')}
          <span role="img" aria-label={t('clientTrainingEditor.results.moodValue', { value: execution.mood })} className="flex gap-0.5">
            {MOODS.map((dot) => (
              <span key={dot} aria-hidden="true" className={cn('size-2 rounded-full', dot <= (execution.mood ?? 0) ? 'bg-ink' : 'bg-line')} />
            ))}
          </span>
        </span>
      )}
    </div>
  );
}

interface LineProps {
  exercise: ExerciseResult;
  muscles: MuscleSet | undefined;
  recorded: boolean;
  /** The Day view's layout: planned and done in their own columns. */
  columns: boolean;
  clientFirstName: string;
}

function ExerciseLine({ exercise, muscles, recorded, columns, clientFirstName }: LineProps) {
  const { t } = useTranslation();
  const figures = useFigures();
  const logged = figures.logged(exercise);
  const planned = figures.planned(exercise);
  return (
    <li aria-label={exercise.name} className="flex flex-wrap items-start gap-2.5 border-t border-line py-2 first:border-t-0">
      {recorded &&
        (exercise.done ? (
          <Check role="img" aria-label={t('clientTrainingEditor.status.done')} className="mt-0.5 size-4 shrink-0 text-success-ink" />
        ) : (
          <Circle role="img" aria-label={t('clientTrainingEditor.results.notDone')} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ))}
      <span className="flex min-w-32 flex-1 flex-col">
        <span className="font-semibold text-ink">{exercise.name}</span>
        {!columns && planned && (
          <span className="text-meta text-muted-foreground">
            {t('clientTrainingEditor.results.planned')} {planned}
          </span>
        )}
      </span>
      {muscles && <RowMuscles muscles={muscles} className="max-w-1/3 justify-end" />}
      {columns && (
        <span className={cn(PLANNED_COLUMN, 'text-meta text-ink tabular-nums')}>
          <span className="sr-only">{t('clientTrainingEditor.results.planned')} </span>
          {planned}
        </span>
      )}
      {recorded && (
        <span className={cn('flex flex-col gap-1', columns ? DONE_COLUMN : 'max-w-1/3 items-end')}>
          <span className="sr-only">{t('clientTrainingEditor.results.did', { name: clientFirstName })}</span>
          {/* Chips in the Day view's column, a line of figures with the weight below in the popup. */}
          <span className={cn('flex flex-wrap items-center gap-1', !columns && 'flex-col items-end gap-0')}>
            {logged.sets.length > 0 && (
              <span className={cn('flex flex-wrap items-center gap-1', !columns && 'justify-end')}>
                {logged.sets.map((set, index) => {
                  const verdict = t(set.asPlanned ? 'clientTrainingEditor.results.asPlanned' : 'clientTrainingEditor.results.differs');
                  return (
                    <Fragment key={index}>
                      {!columns && index > 0 && (
                        <span aria-hidden="true" className="text-muted-foreground">
                          ·
                        </span>
                      )}
                      <span
                        title={verdict}
                        className={cn(
                          'font-semibold tabular-nums',
                          columns && 'min-w-6 rounded-md px-1.5 text-center text-meta',
                          columns && (set.asPlanned ? 'bg-success-soft text-success-ink' : 'bg-caution-soft text-caution-ink'),
                          !columns && (set.asPlanned ? 'text-ink' : 'text-caution-ink'),
                          !set.asPlanned && 'underline decoration-dotted underline-offset-2',
                        )}
                      >
                        {set.figure}
                        <span className="sr-only"> {verdict}</span>
                      </span>
                    </Fragment>
                  );
                })}
              </span>
            )}
            {logged.sets.length === 0 && (
              <span className="text-meta font-semibold text-muted-foreground">
                {t(exercise.done ? 'clientTrainingEditor.status.done' : 'clientTrainingEditor.results.notDone')}
              </span>
            )}
            {logged.weight && <span className="text-meta text-muted-foreground">{logged.weight}</span>}
          </span>
        </span>
      )}
    </li>
  );
}

interface BlockProps extends Omit<LineProps, 'exercise' | 'muscles'> {
  block: BlockResult;
  index: number;
  muscles: ReadonlyMap<string, MuscleSet>;
}

function Block({ block, index, muscles, recorded, columns, clientFirstName }: BlockProps) {
  const { t } = useTranslation();
  const score = useScore();
  const scored = block.score ? score(block.score) : undefined;
  const letter = blockLetter(index);
  return (
    <li aria-label={t('sessionsPage.editor.blocks.label', { letter, name: block.name })} className="flex flex-col rounded-xl border border-line bg-card px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-copy font-bold text-ink">
          {letter}
        </span>
        <span className="min-w-0 flex-1 font-display text-copy font-semibold text-ink">{block.name}</span>
        <WorkoutFormatChip workout={{ format: block.format, formatConfig: block.formatConfig }} />
        {scored && <span className="text-copy font-semibold text-ink">{t('clientTrainingEditor.results.score', { score: scored })}</span>}
      </div>
      {columns && (
        <div aria-hidden="true" className="flex gap-2.5 border-b border-line py-1 text-label font-bold tracking-label text-muted-foreground uppercase">
          <span className="flex-1" />
          <span data-column="" className={PLANNED_COLUMN}>
            {t('clientTrainingEditor.results.planned')}
          </span>
          {recorded && (
            <span data-column="" className={DONE_COLUMN}>
              {t('clientTrainingEditor.results.did', { name: clientFirstName })}
            </span>
          )}
        </div>
      )}
      <ul className="flex flex-col text-copy">
        {block.exercises.map((exercise) => (
          <ExerciseLine
            key={exercise.key}
            exercise={exercise}
            muscles={muscles.get(exercise.externalId)}
            recorded={recorded}
            columns={columns}
            clientFirstName={clientFirstName}
          />
        ))}
      </ul>
    </li>
  );
}

/** The blocks and both notes. Done figures show once there is something recorded, or the session was missed. */
export function SessionResults({ session, facts, clientFirstName, columns = false }: Omit<LockedSessionProps, 'planId'> & { columns?: boolean }) {
  const { t } = useTranslation();
  const { blocks } = sessionResult(session, facts.execution);
  const recorded = facts.execution !== undefined || facts.status === 'missed';
  const draft = useMemo(() => draftFromSession(session, new Map()), [session]);
  const muscles = useExerciseMuscles(draft, NO_COPIES);
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {blocks.map((block, index) => (
          <Block key={block.key} block={block} index={index} muscles={muscles} recorded={recorded} columns={columns} clientFirstName={clientFirstName} />
        ))}
      </ol>
      {facts.execution?.notes && (
        <p className="flex gap-2 text-copy text-ink">
          <MessageSquare className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">{t('clientTrainingEditor.results.clientNote', { name: clientFirstName, note: facts.execution.notes })}</span>
        </p>
      )}
      {session.notes && (
        <p className="flex gap-2 text-copy text-muted-foreground">
          <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">{t('clientTrainingEditor.results.coachNote', { note: session.notes })}</span>
        </p>
      )}
    </div>
  );
}

/** Only a partly done session can be marked finished. */
export function FinishButton({ planId, session, facts, clientFirstName }: LockedSessionProps) {
  const { t } = useTranslation();
  const finish = useFinishClientSession(planId, session.sessionId ?? '', clientFirstName);
  if (facts.status !== 'partly' || facts.reason === 'Closed') {
    return null;
  }
  return (
    <Button type="button" variant="outline" size="sm" disabled={finish.isPending} onClick={() => finish.mutate()}>
      <Flag className="size-4" aria-hidden="true" />
      {t('clientTrainingEditor.results.finish')}
    </Button>
  );
}

function useLockReason(facts: SessionFacts, clientFirstName: string): string {
  const { t } = useTranslation();
  return t(`clientTrainingEditor.locks.reason.${facts.reason ?? 'DayPassed'}`, { name: clientFirstName });
}

interface PopupProps extends LockedSessionProps {
  /** "Tue, Nov 17", or the weekday without a start date. */
  dateLabel: string;
  dayName: string;
  onClose: () => void;
  onOpenDay: () => void;
}

/** The body of the popover of a locked session on the Program grid. */
export function LockedSessionPopup({ dateLabel, dayName, onClose, onOpenDay, ...props }: PopupProps) {
  const { t } = useTranslation();
  const reason = useLockReason(props.facts, props.clientFirstName);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <StatusBadge status={props.facts.status} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="font-display text-panel-title font-semibold text-ink">
            {props.session.name} · {dateLabel}
          </h2>
          <p className="flex items-center gap-1.5 text-body text-muted-foreground">
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            {reason}
          </p>
        </div>
        <button
          type="button"
          aria-label={t('trainingTemplates.editor.popover.close')}
          onClick={onClose}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <SessionSummary session={props.session} facts={props.facts} />
      <SessionResults session={props.session} facts={props.facts} clientFirstName={props.clientFirstName} />
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
        {props.facts.execution && <p className="min-w-0 flex-1 basis-40 text-meta text-muted-foreground">{t('clientTrainingEditor.results.kept')}</p>}
        <div className="ml-auto flex items-center gap-2">
          <FinishButton {...props} />
          <Button type="button" variant="outline" size="sm" onClick={onOpenDay}>
            {t('trainingTemplates.editor.popover.openDay', { day: dayName })}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** A locked session's panel in the Day view. */
export function LockedSessionPanel(props: LockedSessionProps) {
  const { t } = useTranslation();
  const name = props.session.name ?? '';
  return (
    <section data-testid="day-session-panel" aria-label={name} className="flex flex-col gap-3 rounded-2xl bg-grid p-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <Lock role="img" aria-label={t('clientTrainingEditor.status.locked')} className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="min-w-0 truncate font-display text-panel-title font-semibold text-ink">{name}</h2>
        <SessionSummary session={props.session} facts={props.facts} />
        <div className="ml-auto">
          <FinishButton {...props} />
        </div>
      </header>
      <SessionResults session={props.session} facts={props.facts} clientFirstName={props.clientFirstName} columns />
    </section>
  );
}
