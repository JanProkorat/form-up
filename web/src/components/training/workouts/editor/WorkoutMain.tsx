import { useMemo, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { Timer } from 'lucide-react';
import { WorkoutFormat } from '@/api/generated';
import { EditorCard } from '@/components/training/workouts/editor/EditorControls';
import ExerciseRow from '@/components/training/workouts/editor/ExerciseRow';
import { LIBRARY_DRAG, LIST_ID, ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import {
  buildConfig,
  isCircuitDraft,
  slotOwner,
  summarize,
  totalRoundsOf,
  type CopyControl,
  type DraftExercise,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { whiteboardOf } from '@/components/training/workouts/workoutWhiteboard';
import { roundsCount, usesRounds } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';

type Edit = (update: (draft: WorkoutDraft) => WorkoutDraft) => void;

/** "How it runs": the whiteboard line and the sentence under it, rebuilt from the draft on every edit. */
function HowItRuns({ draft }: { draft: WorkoutDraft }) {
  const { t } = useTranslation();
  const board = whiteboardOf(draft, t);
  return (
    <EditorCard title={t('workoutsPage.setup.howItRuns.title')} meta={t('workoutsPage.setup.howItRuns.live')}>
      <div className="flex items-start gap-3 rounded-xl bg-training-soft px-3.5 py-3">
        <Timer className="mt-0.5 size-5 shrink-0 text-training-ink" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-1">
          <p data-testid="whiteboard-line" className="font-display text-auth-title font-semibold text-training-ink">
            {board.line === '' ? t('workoutsPage.setup.howItRuns.empty') : board.line}
          </p>
          <p data-testid="whiteboard-sentence" className="text-body text-foreground">
            {board.sentence}
          </p>
        </div>
      </div>
    </EditorCard>
  );
}

interface StripProps {
  draft: WorkoutDraft;
}

/** Cell look per exercise: solid, half tint, soft with a ring; the shade cycles so neighbours differ. */
function shade(format: WorkoutFormat, ownerIndex: number): { style: CSSProperties; className: string } {
  const color = FORMAT_COLORS[format];
  switch (ownerIndex % 3) {
    case 0:
      return { style: { background: color }, className: 'text-primary-foreground' };
    case 1:
      return { style: { background: `color-mix(in srgb, ${color} 40%, transparent)` }, className: 'text-ink' };
    default:
      return { style: { background: `color-mix(in srgb, ${color} 10%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${color}` }, className: 'text-ink' };
  }
}

/** The EMOM minute plan or the Tabata round plan as one strip; a slot nobody claims reads as rest. */
function SlotStrip({ draft }: StripProps) {
  const { t } = useTranslation();
  const total = totalRoundsOf(draft);
  const config = buildConfig(draft.format, draft.fields);
  const isEmom = draft.format === WorkoutFormat.EMOM;
  const label = t(isEmom ? 'workoutsPage.editor.strip.emom' : 'workoutsPage.editor.strip.tabata');
  return (
    <ol role="img" aria-label={label} className="flex flex-wrap gap-1">
      {Array.from({ length: total }, (_, index) => index + 1).map((slot) => {
        const owner = slotOwner(draft.exercises, slot);
        const ownerIndex = owner ? draft.exercises.indexOf(owner) : -1;
        const look = owner ? shade(draft.format, ownerIndex) : null;
        const work = (
          <div
            data-testid="slot-cell"
            data-slot={slot}
            data-owner={owner?.exerciseExternalId ?? ''}
            style={look?.style}
            className={cn(
              'flex h-11.5 min-w-0 flex-col justify-center rounded-lg px-1.5 text-meta font-bold',
              isEmom ? 'min-w-22 flex-1' : 'min-w-28 flex-2',
              look ? look.className : 'bg-muted text-muted-foreground',
            )}
          >
            <span className="truncate opacity-80">
              {isEmom ? t('workoutsPage.editor.strip.min', { number: slot }) : t('workoutsPage.editor.strip.round', { number: slot, seconds: config?.workSeconds ?? 0 })}
            </span>
            <span className="truncate">{owner ? owner.exerciseName : t('workoutsPage.editor.strip.rest')}</span>
          </div>
        );
        if (isEmom) {
          return (
            <li key={slot} className="flex min-w-22 flex-1">
              {work}
            </li>
          );
        }
        return (
          <li key={slot} className="flex min-w-44 flex-3 gap-1">
            {work}
            <div
              aria-hidden="true"
              className="flex h-11.5 min-w-16 flex-1 flex-col justify-center rounded-lg bg-muted px-1.5 text-meta font-bold text-muted-foreground"
            >
              <span className="truncate opacity-80">{t('workoutsPage.editor.strip.restSeconds', { seconds: config?.restSeconds ?? 0 })}</span>
              <span className="truncate">{t('workoutsPage.editor.strip.rest')}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface ListProps {
  draft: WorkoutDraft;
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  edit: Edit;
  copies?: CopyControl;
}

function supersetPosition(exercises: readonly DraftExercise[], index: number): 'start' | 'middle' | 'end' | null {
  const group = exercises[index]?.supersetGroup ?? null;
  if (group === null) {
    return null;
  }
  const before = exercises[index - 1]?.supersetGroup === group;
  const after = exercises[index + 1]?.supersetGroup === group;
  return before ? (after ? 'middle' : 'end') : 'start';
}

/** The sortable exercise list; also catches a library drop below the last row or into an empty workout. */
function ExerciseList({ draft, readOnly, invalid, edit, copies }: ListProps) {
  const { t } = useTranslation();
  const { ref, isDropTarget } = useDroppable({ id: LIST_ID, accept: [ROW_DRAG, LIBRARY_DRAG], disabled: readOnly });
  return (
    <div ref={ref} data-testid="workout-exercise-list" className="flex flex-col gap-2">
      {draft.exercises.length > 0 && (
        <ol className="flex flex-col">
          {draft.exercises.map((exercise, index) => (
            <ExerciseRow
              key={exercise.key}
              draft={draft}
              exercise={exercise}
              index={index}
              readOnly={readOnly}
              invalid={invalid}
              superset={supersetPosition(draft.exercises, index)}
              edit={edit}
              copies={copies}
            />
          ))}
        </ol>
      )}
      {!readOnly && (
        <div
          className={cn(
            'flex h-10 items-center justify-center rounded-xl border border-dashed text-body text-muted-foreground',
            isDropTarget ? 'border-ink text-ink' : 'border-line',
          )}
        >
          {t('workoutsPage.editor.drop')}
        </div>
      )}
      {readOnly && draft.exercises.length === 0 && (
        <p className="text-body text-muted-foreground">{t('workoutsPage.editor.noExercises')}</p>
      )}
    </div>
  );
}

type Props = ListProps;

/** The editor's main area: the format's own cards (banner, minute / round plan, exercise list). */
export default function WorkoutMain({ draft, readOnly, invalid, edit, copies }: Props) {
  const { t } = useTranslation();
  const summary = useMemo(() => summarize(draft), [draft]);
  const config = buildConfig(draft.format, draft.fields);
  const list = <ExerciseList draft={draft} readOnly={readOnly} invalid={invalid} edit={edit} copies={copies} />;
  const count = t('workoutsPage.meta.exercises', { count: summary.exercises });

  const rounds = usesRounds(draft.format) ? roundsCount(draft.format, draft.fields) : 1;
  const eachRound = rounds >= 2 ? `${t('workoutsPage.setup.eachRound')} · ` : '';

  if (draft.format === WorkoutFormat.Standard) {
    const sets = isCircuitDraft(draft) ? '' : ` · ${t('workoutsPage.meta.sets', { count: summary.sets })}`;
    return (
      <>
        <HowItRuns draft={draft} />
        <EditorCard
          title={t('workoutsPage.editor.main.exercises')}
          meta={`${eachRound}${count}${sets}${readOnly ? '' : ` · ${t('workoutsPage.editor.main.dragToReorder')}`}`}
        >
          {list}
        </EditorCard>
      </>
    );
  }

  if (draft.format === WorkoutFormat.ForTime || draft.format === WorkoutFormat.AMRAP) {
    const forTime = draft.format === WorkoutFormat.ForTime;
    return (
      <>
        <HowItRuns draft={draft} />
        <EditorCard
          title={t(forTime ? 'workoutsPage.editor.main.steps' : 'workoutsPage.editor.main.round')}
          meta={
            forTime
              ? `${eachRound}${t('workoutsPage.editor.main.stepCount', { count: summary.exercises })}`
              : `${count} · ${t('workoutsPage.editor.main.repsCount', { count: summary.reps })}`
          }
        >
          {list}
        </EditorCard>
      </>
    );
  }

  const isEmom = draft.format === WorkoutFormat.EMOM;
  const total = summary.totalSlots;
  const planMeta = isEmom
    ? t('workoutsPage.editor.main.emomMeta', {
        total,
        interval: config?.intervalSeconds ?? 0,
        work: summary.workSlots,
        rest: Math.max(total - summary.workSlots, 0),
      })
    : t('workoutsPage.editor.main.tabataMeta', {
        rounds: total,
        work: config?.workSeconds ?? 0,
        rest: config?.restSeconds ?? 0,
        minutes: Math.round((((config?.workSeconds ?? 0) + (config?.restSeconds ?? 0)) * total) / 6) / 10,
      });
  return (
    <>
      <HowItRuns draft={draft} />
      <EditorCard title={t(isEmom ? 'workoutsPage.editor.main.minutePlan' : 'workoutsPage.editor.main.roundPlan')} meta={planMeta}>
        <SlotStrip draft={draft} />
      </EditorCard>
      <EditorCard
        title={t('workoutsPage.editor.main.exercises')}
        meta={readOnly ? count : t(isEmom ? 'workoutsPage.editor.main.tapMinutes' : 'workoutsPage.editor.main.tapRounds')}
      >
        {list}
      </EditorCard>
    </>
  );
}
