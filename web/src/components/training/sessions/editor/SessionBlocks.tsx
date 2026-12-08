import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { Dumbbell, GripVertical, Pencil, Plus, StickyNote, Timer, X } from 'lucide-react';
import { WorkoutFormat } from '@/api/generated';
import {
  BLOCKS_LIST_ID,
  BLOCK_DRAG,
  BLOCK_ACCEPTS,
} from '@/components/training/sessions/editor/session-editor-drag';
import {
  blockLetter,
  blockMinutes,
  blockView,
  editBlockRows,
  type SessionBlock,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';
import ExerciseRow from '@/components/training/workouts/editor/ExerciseRow';
import { ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import { patchExercise, type DraftExercise, type WorkoutDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { MEASURE_TARGET } from '@/components/training/workouts/workoutFormatModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';

type EditRows = (blockKey: string, update: (view: WorkoutDraft) => WorkoutDraft) => void;

/** The target of a block row's first set: "10" reps, "45 s" or "200 m". */
function targetText(exercise: DraftExercise): string {
  const first = exercise.sets[0];
  if (!first) {
    return '';
  }
  const target = MEASURE_TARGET[exercise.movementType];
  if (target === 'durationSeconds') {
    return first.durationSeconds ? `${first.durationSeconds} s` : '';
  }
  if (target === 'distanceMeters') {
    return first.distanceMeters ? `${first.distanceMeters} m` : '';
  }
  return first.reps;
}

interface RowNoteProps {
  exercise: DraftExercise;
  onChange: (notes: string) => void;
}

/** The note of one block row: "+ Add note" when empty, the note as a chip otherwise, an input while editing. */
function RowNote({ exercise, onChange }: RowNoteProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const name = exercise.exerciseName;
  if (editing) {
    return (
      <Input
        autoFocus
        value={exercise.notes}
        aria-label={t('workoutsPage.editor.row.noteLabel', { name })}
        placeholder={t('workoutsPage.editor.row.notePlaceholder')}
        maxLength={1000}
        className="h-7 max-w-md text-body"
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault();
            setEditing(false);
          }
        }}
      />
    );
  }
  if (exercise.notes.trim() !== '') {
    return (
      <button
        type="button"
        aria-label={t('workoutsPage.editor.row.editNote', { name })}
        onClick={() => setEditing(true)}
        className="flex w-fit max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-left text-body text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <StickyNote className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{exercise.notes}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label={t('workoutsPage.editor.row.addNoteFor', { name })}
      onClick={() => setEditing(true)}
      className="flex w-fit items-center gap-1.5 rounded-md text-meta font-semibold text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Plus className="size-3" aria-hidden="true" />
      {t('workoutsPage.editor.row.addNote')}
    </button>
  );
}

interface SummaryRowsProps {
  block: SessionBlock;
  readOnly: boolean;
  editRows: EditRows;
}

/** The block's rows as the board shows them: a short line per exercise, notes editable in place. */
function SummaryRows({ block, readOnly, editRows }: SummaryRowsProps) {
  const { t } = useTranslation();
  const standard = block.format === WorkoutFormat.Standard;
  const color = FORMAT_COLORS[block.format];
  return (
    <>
      <ul className="flex flex-col">
        {block.exercises.map((exercise) => {
          const first = exercise.sets[0];
          const lead = standard ? '' : targetText(exercise);
          const detail = standard
            ? [
                first
                  ? `${exercise.sets.length} × ${MEASURE_TARGET[exercise.movementType] === 'reps' ? first.reps || '—' : targetText(exercise) || '—'}`
                  : '',
                first?.weightKg ? `${first.weightKg} kg` : '',
                first?.restSeconds ? t('sessionsPage.editor.blocks.rest', { seconds: first.restSeconds }) : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : first?.weightKg
              ? `${first.weightKg} kg`
              : '';
          return (
            <li
              key={exercise.key}
              data-testid="block-row"
              className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-line py-2 first:border-t-0"
            >
              {!standard && (
                <span className="w-9 shrink-0 text-copy font-bold" style={{ color }}>
                  {lead}
                </span>
              )}
              <div className="flex min-w-40 flex-1 flex-col gap-1">
                <span className="text-copy font-semibold text-ink">{exercise.exerciseName}</span>
                {readOnly ? (
                  exercise.notes.trim() !== '' && (
                    <span className="flex w-fit max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-body text-foreground">
                      <StickyNote className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate">{exercise.notes}</span>
                    </span>
                  )
                ) : (
                  <RowNote
                    exercise={exercise}
                    onChange={(notes) => editRows(block.key, (view) => patchExercise(view, exercise.key, { notes }))}
                  />
                )}
              </div>
              {detail && <span className="ml-auto text-copy text-foreground">{detail}</span>}
            </li>
          );
        })}
      </ul>
      {(block.format === WorkoutFormat.ForTime || block.format === WorkoutFormat.AMRAP) && (
        <p className="text-body text-muted-foreground">
          {t('sessionsPage.editor.blocks.score', { score: t(`workoutsPage.editor.score.${block.format}`) })}
        </p>
      )}
    </>
  );
}

interface EditRowsProps {
  block: SessionBlock;
  invalid: ReadonlySet<string>;
  editRows: EditRows;
}

/** Inline editing of a block: the workout editor's rows and set tables, without supersets, slots, goals or rep ranges. */
function EditableRows({ block, invalid, editRows }: EditRowsProps) {
  const view = blockView(block);
  return (
    <ol className="flex flex-col">
      {block.exercises.map((exercise, index) => (
        <ExerciseRow
          key={exercise.key}
          draft={view}
          exercise={exercise}
          index={index}
          readOnly={false}
          invalid={invalid}
          superset={null}
          group={`${ROW_DRAG}:${block.key}`}
          sessionRules
          edit={(update) => editRows(block.key, update)}
        />
      ))}
    </ol>
  );
}

interface SortableState {
  ref: (element: Element | null) => void;
  handleRef: (element: Element | null) => void;
  isDragging: boolean;
  isDropTarget: boolean;
}

interface CardProps {
  block: SessionBlock;
  index: number;
  readOnly: boolean;
  editing: boolean;
  invalid: ReadonlySet<string>;
  onToggleEdit: () => void;
  onRemove: () => void;
  editRows: EditRows;
}

function BlockCardBody({
  block,
  index,
  readOnly,
  editing,
  invalid,
  onToggleEdit,
  onRemove,
  editRows,
  sortable,
}: CardProps & { sortable: SortableState | null }) {
  const { t } = useTranslation();
  const letter = blockLetter(index);
  const linked = block.kind === 'workout' && block.source !== null;
  const kindChip =
    block.kind === 'exercise'
      ? t('sessionsPage.editor.blocks.exercise')
      : linked
        ? t('sessionsPage.editor.blocks.workoutFrom', { name: block.source?.sourceWorkoutName ?? '' })
        : t('sessionsPage.editor.blocks.workout');
  const chipClass = 'inline-flex h-6 max-w-full items-center rounded-md border border-line bg-card px-2 text-meta font-semibold text-foreground';

  return (
    <li
      ref={sortable?.ref}
      data-testid="session-block"
      aria-label={t('sessionsPage.editor.blocks.label', { letter, name: block.name })}
      className={cn(
        'flex flex-col gap-2 rounded-card border border-line bg-card px-4 py-3.5',
        sortable?.isDragging && 'opacity-50',
        sortable?.isDropTarget && !sortable.isDragging && 'border-t-2 border-t-ink',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-x-2.5 gap-y-1.5">
          {!readOnly && (
            <button
              ref={sortable?.handleRef}
              type="button"
              aria-label={t('sessionsPage.editor.blocks.reorder', { letter })}
              className="flex size-5 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </button>
          )}
          <span
            aria-hidden="true"
            data-testid="block-letter"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-copy font-bold text-ink"
          >
            {letter}
          </span>
          <h3 className="min-w-0 truncate font-display text-copy font-semibold text-ink" title={block.name}>
            {block.name}
          </h3>
          <span className={chipClass}>
            <span className="truncate">{kindChip}</span>
          </span>
          {block.source?.isChanged && <span className={chipClass}>{t('sessionsPage.editor.blocks.changed')}</span>}
        </div>
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          <WorkoutFormatChip workout={{ format: block.format, formatConfig: block.formatConfig }} />
          <span className="text-copy whitespace-nowrap text-muted-foreground">
            {t('sessionsPage.editor.header.approx', { count: blockMinutes(block) })}
          </span>
          {!readOnly && (
            <>
              <Button
                type="button"
                variant="outline"
                className="size-7.5"
                aria-pressed={editing}
                aria-label={t('sessionsPage.editor.blocks.edit', { letter })}
                title={t('sessionsPage.editor.blocks.edit', { letter })}
                onClick={onToggleEdit}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="size-7.5"
                aria-label={t('sessionsPage.editor.blocks.remove', { letter })}
                title={t('sessionsPage.editor.blocks.remove', { letter })}
                onClick={onRemove}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="pl-0 @min-[44rem]:pl-10">
        {editing && !readOnly ? (
          <EditableRows block={block} invalid={invalid} editRows={editRows} />
        ) : (
          <SummaryRows block={block} readOnly={readOnly} editRows={editRows} />
        )}
      </div>
    </li>
  );
}

function SortableBlockCard(props: CardProps) {
  const sortable = useSortable({
    id: props.block.key,
    index: props.index,
    group: BLOCK_DRAG,
    type: BLOCK_DRAG,
    accept: BLOCK_ACCEPTS.filter((type) => type !== ROW_DRAG),
    plugins: [],
    data: { kind: 'block', key: props.block.key },
  });
  return <BlockCardBody {...props} sortable={sortable} />;
}

function BlockCard(props: CardProps) {
  return props.readOnly ? <BlockCardBody {...props} sortable={null} /> : <SortableBlockCard {...props} />;
}

interface ListProps {
  draft: SessionDraft;
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  editingKey: string | null;
  onEditingChange: (key: string | null) => void;
  edit: (update: (draft: SessionDraft) => SessionDraft, coalesceKey?: string) => void;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

/** The lettered block list; also catches a library drop below the last block or into an empty session. */
export default function SessionBlocks({ draft, readOnly, invalid, editingKey, onEditingChange, edit, onBrowse }: ListProps) {
  const { t } = useTranslation();
  const { ref, isDropTarget } = useDroppable({
    id: BLOCKS_LIST_ID,
    accept: BLOCK_ACCEPTS.filter((type) => type !== ROW_DRAG),
    disabled: readOnly,
  });
  const editRows: EditRows = (blockKey, update) => edit((current) => editBlockRows(current, blockKey, update));
  const empty = draft.blocks.length === 0;

  return (
    <div ref={ref} data-testid="session-block-list" className="flex flex-col gap-3">
      {!empty && (
        <ol className="flex flex-col gap-3">
          {draft.blocks.map((block, index) => (
            <BlockCard
              key={block.key}
              block={block}
              index={index}
              readOnly={readOnly}
              editing={editingKey === block.key}
              invalid={invalid}
              onToggleEdit={() => onEditingChange(editingKey === block.key ? null : block.key)}
              onRemove={() => {
                if (editingKey === block.key) {
                  onEditingChange(null);
                }
                edit((current) => ({ ...current, blocks: current.blocks.filter((candidate) => candidate.key !== block.key) }));
              }}
              editRows={editRows}
            />
          ))}
        </ol>
      )}
      {!readOnly && !empty && (
        <div
          className={cn(
            'flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed text-body text-muted-foreground',
            isDropTarget ? 'border-ink text-ink' : 'border-line',
          )}
        >
          <Plus className="size-4" aria-hidden="true" />
          {t('sessionsPage.editor.blocks.drop')}
        </div>
      )}
      {!readOnly && empty && (
        <div
          className={cn(
            'flex min-h-80 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center',
            isDropTarget ? 'border-ink' : 'border-line',
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-training-soft text-training-ink">
            <Timer className="size-5" aria-hidden="true" />
          </span>
          <h2 className="font-display text-auth-title font-semibold text-ink">{t('sessionsPage.editor.empty.title')}</h2>
          <p className="max-w-md text-copy text-muted-foreground">{t('sessionsPage.editor.empty.body')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" onClick={() => onBrowse('workouts')}>
              <Timer aria-hidden="true" />
              {t('sessionsPage.editor.empty.browseWorkouts')}
            </Button>
            <Button type="button" variant="outline" onClick={() => onBrowse('exercises')}>
              <Dumbbell aria-hidden="true" />
              {t('sessionsPage.editor.empty.browseExercises')}
            </Button>
          </div>
        </div>
      )}
      {readOnly && empty && <p className="text-body text-muted-foreground">{t('sessionsPage.editor.empty.readOnly')}</p>}
    </div>
  );
}
