import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { ArrowRight, Copy, GripVertical, Pencil, Plus, Timer, Trash2, X } from 'lucide-react';
import type { TrainingSession } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { BLOCK_ACCEPTS, BLOCK_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import {
  blockLetter,
  blockMinutes,
  estimateMinutes,
  summarizeSession,
  type SessionBlock,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { useSessionBodyParts } from '@/components/training/sessions/editor/useSessionBodyParts';
import {
  SESSION_POPOVER_ACCEPTS,
  SESSION_POPOVER_DROP_ID,
  type SessionActionsRegistry,
} from '@/components/training/templates/editor/template-session-drag';
import type { TemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { useSessionBlocks } from '@/components/training/templates/editor/useSessionBlocks';
import { useTemplateSessionActions } from '@/components/training/templates/editor/useTemplateSessionActions';
import { ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import type { DraftExercise } from '@/components/training/workouts/editor/workoutEditorModel';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { MEASURE_TARGET } from '@/components/training/workouts/workoutFormatModel';
import { WorkoutFormat } from '@/api/generated';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const MAX_NOTE_LENGTH = 1000;
const NO_COPIES: never[] = [];

/** "4 × 6 · 80 kg · rest 120 s": the first set's target, the weight and (for sets & reps) the rest, as plain text. */
function setDetail(exercise: DraftExercise, standard: boolean, rest: (seconds: string) => string): string {
  const first = exercise.sets[0];
  if (!first) {
    return '';
  }
  const target = MEASURE_TARGET[exercise.movementType];
  const lead =
    target === 'durationSeconds'
      ? first.durationSeconds && `${first.durationSeconds} s`
      : target === 'distanceMeters'
        ? first.distanceMeters && `${first.distanceMeters} m`
        : first.reps && (first.repsMax ? `${first.reps}–${first.repsMax}` : first.reps);
  return [
    lead ? (standard ? `${exercise.sets.length} × ${lead}` : lead) : '',
    first.weightKg ? `${first.weightKg} kg` : '',
    standard && first.restSeconds ? rest(first.restSeconds) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

interface RowProps {
  block: SessionBlock;
  index: number;
  readOnly: boolean;
  onEdit: () => void;
  onRemove: () => void;
}

interface SortableState {
  ref: (element: Element | null) => void;
  handleRef: (element: Element | null) => void;
  isDragging: boolean;
  isDropTarget: boolean;
}

function BlockRowBody({ block, index, readOnly, onEdit, onRemove, sortable }: RowProps & { sortable: SortableState | null }) {
  const { t } = useTranslation();
  const letter = blockLetter(index);
  const standard = block.format === WorkoutFormat.Standard;
  const kind =
    block.kind === 'exercise'
      ? t('sessionsPage.editor.blocks.exercise')
      : block.source
        ? t('sessionsPage.editor.blocks.workoutFrom', { name: block.source.sourceWorkoutName ?? '' })
        : t('sessionsPage.editor.blocks.workout');

  return (
    <li
      ref={sortable?.ref}
      data-testid="popover-block"
      aria-label={t('sessionsPage.editor.blocks.label', { letter, name: block.name })}
      className={cn(
        'flex items-start gap-3 border-t border-line py-3 first:border-t-0',
        sortable?.isDragging && 'opacity-50',
        sortable?.isDropTarget && !sortable.isDragging && 'border-t-2 border-t-ink',
      )}
    >
      {!readOnly && (
        <button
          ref={sortable?.handleRef}
          type="button"
          aria-label={t('sessionsPage.editor.blocks.reorder', { letter })}
          className="mt-2 flex size-5 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      )}
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-copy font-bold text-ink">
        {letter}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-copy font-semibold text-ink">{block.name}</span>
          <span className="text-body text-muted-foreground">{kind}</span>
        </div>
        <ul className="flex flex-col gap-0.5">
          {block.exercises.map((exercise) => {
            const detail = setDetail(exercise, standard, (seconds) => t('sessionsPage.editor.blocks.rest', { seconds }));
            return (
              <li key={exercise.key} data-testid="popover-exercise" className="text-copy text-ink">
                {[exercise.exerciseName, detail].filter(Boolean).join(' · ')}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <WorkoutFormatChip workout={{ format: block.format, formatConfig: block.formatConfig }} />
        <span className="text-copy whitespace-nowrap text-muted-foreground">{t('sessionsPage.editor.header.approx', { count: blockMinutes(block) })}</span>
        {!readOnly && (
          <>
            <button
              type="button"
              aria-label={t('sessionsPage.editor.blocks.edit', { letter })}
              title={t('sessionsPage.editor.blocks.edit', { letter })}
              onClick={onEdit}
              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('sessionsPage.editor.blocks.remove', { letter })}
              title={t('sessionsPage.editor.blocks.remove', { letter })}
              onClick={onRemove}
              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function SortableBlockRow(props: RowProps) {
  const sortable = useSortable({
    id: props.block.key,
    index: props.index,
    group: BLOCK_DRAG,
    type: BLOCK_DRAG,
    accept: BLOCK_ACCEPTS.filter((type) => type !== ROW_DRAG),
    plugins: [],
    data: { kind: 'block', key: props.block.key },
  });
  return <BlockRowBody {...props} sortable={sortable} />;
}

function BlockRow(props: RowProps) {
  return props.readOnly ? <BlockRowBody {...props} sortable={null} /> : <SortableBlockRow {...props} />;
}

interface Props {
  session: TrainingSession;
  weekNumber: number;
  dayOfWeek: number;
  state: TemplateEditorState;
  readOnly: boolean;
  registry: SessionActionsRegistry;
  onClose: () => void;
}

/** The body of the session popover on the Program grid: blocks as text, a drop zone, a summary, the client note, copy to weeks and links. */
export default function TemplateSessionPopover({ session, weekNumber, dayOfWeek, state, readOnly, registry, onClose }: Props) {
  const { t } = useTranslation();
  const sessionId = session.sessionId ?? '';
  const { draft, editDraft, setNote } = useSessionBlocks({ session, edit: state.edit, readOnly, registry });
  const actions = useTemplateSessionActions(state, session);
  const [chosen, setChosen] = useState<number[]>([]);
  const { ref: dropRef, isDropTarget } = useDroppable({ id: SESSION_POPOVER_DROP_ID, accept: SESSION_POPOVER_ACCEPTS, disabled: readOnly });
  const bodyParts = useSessionBodyParts(draft, NO_COPIES);
  const summary = useMemo(() => summarizeSession(draft), [draft]);
  const minutes = estimateMinutes(draft.blocks);
  const muscles = [...bodyParts.main.map((muscle) => ({ muscle, main: true })), ...bodyParts.also.map((muscle) => ({ muscle, main: false }))];
  const shortDay = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  const longDay = t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);
  const weekNumbers = state.doc.weeks.map((week) => week.weekNumber ?? 0);
  const noteId = `popover-note-${sessionId}`;

  function toggleWeek(week: number) {
    setChosen((current) => (current.includes(week) ? current.filter((candidate) => candidate !== week) : [...current, week]));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-body text-muted-foreground">{t('trainingTemplates.editor.sessionView.dayWeek', { day: shortDay, week: weekNumber })}</span>
          <h2 className="font-display text-panel-title font-semibold text-ink">
            {t('trainingTemplates.editor.popover.title', { name: session.name ?? '', minutes })}
          </h2>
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

      {draft.blocks.length > 0 && (
        <ol aria-label={t('trainingTemplates.editor.popover.blocks')} className="flex flex-col">
          {draft.blocks.map((block, index) => (
            <BlockRow
              key={block.key}
              block={block}
              index={index}
              readOnly={readOnly}
              onEdit={() => state.openDayOf(sessionId, index)}
              onRemove={() => editDraft((current) => ({ ...current, blocks: current.blocks.filter((candidate) => candidate.key !== block.key) }))}
            />
          ))}
        </ol>
      )}

      {!readOnly && (
        <div
          ref={dropRef}
          data-testid="popover-drop"
          className={cn(
            'flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed px-3 text-center text-body text-muted-foreground',
            isDropTarget ? 'border-training bg-training-soft text-ink' : 'border-line',
          )}
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          {t('trainingTemplates.editor.popover.drop')}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-copy text-ink">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="size-1.5 rounded-full bg-training" aria-hidden="true" />
          {t('trainingTemplates.editor.program.minutes', { count: minutes })}
        </span>
        <span>{t('trainingTemplates.editor.popover.blockCount', { count: summary.blocks })}</span>
        <span>{t('trainingTemplates.editor.popover.exerciseCount', { count: summary.exercises })}</span>
        {muscles.length > 0 && (
          <ul className="ml-auto flex flex-wrap justify-end gap-1.5" aria-label={t('sessionsPage.editor.summary.bodyParts')}>
            {muscles.map(({ muscle, main }) => (
              <li key={`${main ? 'main' : 'also'}-${muscle}`}>
                <MuscleChip muscle={muscle} main={main} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {(!readOnly || (session.notes ?? '') !== '') && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={noteId} className="text-copy font-semibold text-muted-foreground">
            {t('trainingTemplates.editor.popover.note')}
          </Label>
          <Textarea
            id={noteId}
            rows={2}
            value={session.notes ?? ''}
            maxLength={MAX_NOTE_LENGTH}
            disabled={readOnly}
            placeholder={t('trainingTemplates.editor.sessionView.notePlaceholder')}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      )}

      {!readOnly && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-copy font-semibold text-muted-foreground">{t('trainingTemplates.editor.popover.copyTo', { day: longDay })}</legend>
          <div className="flex flex-wrap items-center gap-2">
            {weekNumbers.map((week) => {
              const current = week === weekNumber;
              const picked = chosen.includes(week);
              return (
                <button
                  key={week}
                  type="button"
                  disabled={current}
                  aria-pressed={picked}
                  aria-label={t('trainingTemplates.editor.program.week', { number: week })}
                  onClick={() => toggleWeek(week)}
                  className={cn(
                    'flex size-9 cursor-pointer items-center justify-center rounded-lg border text-copy font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted-foreground',
                    picked ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
                  )}
                >
                  {week}
                </button>
              );
            })}
            <button
              type="button"
              disabled={chosen.length === 0}
              onClick={() => {
                actions.copyToWeeks(chosen);
                setChosen([]);
              }}
              className="ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 text-copy font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Copy className="size-4" aria-hidden="true" />
              {t('trainingTemplates.editor.popover.copy')}
            </button>
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-copy font-semibold">
        {!readOnly ? (
          <button
            type="button"
            disabled={actions.saving}
            onClick={actions.saveToMine}
            className="inline-flex cursor-pointer items-center gap-1.5 text-training-ink outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Timer className="size-4" aria-hidden="true" />
            {t('trainingTemplates.editor.sessionView.saveToMine.button')}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => state.openDayOf(sessionId)}
          className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-ink outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {t('trainingTemplates.editor.popover.openDay', { day: longDay })}
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
