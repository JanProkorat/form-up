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
  MAX_NOTE_LENGTH,
  blockLetter,
  blockMinutes,
  blockView,
  editBlockRows,
  type MuscleSet,
  type PlanFields,
  type SessionBlock,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { ExerciseThumb } from '@/components/training/workouts/editor/ExerciseCell';
import ExerciseRow from '@/components/training/workouts/editor/ExerciseRow';
import { ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import { patchExercise, type WorkoutDraft } from '@/components/training/workouts/editor/workoutEditorModel';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FORMAT_COLORS } from '@/constants/training';
import { cn } from '@/lib/utils';
import RowMuscles from '@/components/training/sessions/editor/RowMuscles';
import { rowFigures } from '@/components/training/sessions/editor/sessionRowFigures';

type EditRows = (blockKey: string, update: (view: WorkoutDraft) => WorkoutDraft) => void;

interface NoteLineProps {
  /** What the note is on: the exercise or workout name, for the accessible names. */
  name: string;
  notes: string;
  readOnly: boolean;
  onChange: (notes: string) => void;
  /** The note is a workout block's, not one exercise's. */
  workout?: boolean;
}

/**
 * A note as the workout editor's exercise rows show it: "Add note" when empty, a chip once written, an input while
 * editing. Read-only shows the chip only.
 */
function NoteLine({ name, notes, readOnly, onChange, workout = false }: NoteLineProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  if (editing && !readOnly) {
    return (
      <Input
        autoFocus
        value={notes}
        aria-label={t(`workoutsPage.editor.row.${workout ? 'workoutNoteLabel' : 'noteLabel'}`, { name })}
        placeholder={t('workoutsPage.editor.row.notePlaceholder')}
        maxLength={MAX_NOTE_LENGTH}
        className="h-7 text-body"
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
  if (notes.trim() !== '') {
    return (
      <button
        type="button"
        disabled={readOnly}
        aria-label={t(`workoutsPage.editor.row.${workout ? 'editWorkoutNote' : 'editNote'}`, { name })}
        onClick={() => setEditing(true)}
        className="flex w-fit max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-left text-body text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default"
      >
        <StickyNote className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{notes}</span>
      </button>
    );
  }
  if (readOnly) {
    return null;
  }
  return (
    <button
      type="button"
      aria-label={t(`workoutsPage.editor.row.${workout ? 'addWorkoutNoteFor' : 'addNoteFor'}`, { name })}
      onClick={() => setEditing(true)}
      className="flex w-fit items-center gap-1.5 rounded-md text-meta font-semibold text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <StickyNote className="size-3" aria-hidden="true" />
      {t('workoutsPage.editor.row.addNote')}
    </button>
  );
}

interface SummaryRowsProps {
  block: SessionBlock;
  readOnly: boolean;
  editRows: EditRows;
  /** Each exercise id's muscles; when given, a row names its body parts beside the exercise. */
  muscles?: ReadonlyMap<string, MuscleSet>;
}


/** The block's rows as the board shows them: number, tile, name with its note, detail; notes editable in place. */
function SummaryRows({ block, readOnly, editRows, muscles }: SummaryRowsProps) {
  const { t } = useTranslation();
  const color = FORMAT_COLORS[block.format];
  return (
    <>
      {/* One grid for all rows (each row a subgrid): the number column fits the block's widest figure, tiles stay aligned. */}
      <ul className="grid grid-cols-[max-content_auto_minmax(0,1fr)_auto_auto] gap-x-3">
        {block.exercises.map((exercise) => {
          const { lead, detail } = rowFigures(exercise, block.format, t);
          const rowMuscles = exercise.exerciseExternalId ? muscles?.get(exercise.exerciseExternalId) : undefined;
          return (
            <li key={exercise.key} data-testid="block-row" className="col-span-full grid grid-cols-subgrid items-center border-t border-line py-2 first:border-t-0">
              <span data-testid="block-row-lead" className="text-copy font-bold whitespace-nowrap tabular-nums" style={{ color }}>
                {lead}
              </span>
              <ExerciseThumb />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-copy font-semibold text-ink">{exercise.exerciseName}</span>
                <NoteLine
                  name={exercise.exerciseName}
                  notes={exercise.notes}
                  readOnly={readOnly}
                  onChange={(notes) => editRows(block.key, (view) => patchExercise(view, exercise.key, { notes }))}
                />
              </div>
              {rowMuscles && <RowMuscles muscles={rowMuscles} className="col-start-4 hidden max-w-80 justify-end @min-[44rem]:flex" />}
              {detail && <span className="col-start-5 text-right text-copy whitespace-nowrap text-foreground">{detail}</span>}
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
  /** Shows the rep-max input of a set table. */
  repRanges: boolean;
}

/** Inline editing of a block: the workout editor's rows and set tables, without supersets, slots or goals. */
function EditableRows({ block, invalid, editRows, repRanges }: EditRowsProps) {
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
          repRanges={repRanges}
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
  onNoteChange: (notes: string) => void;
  editRows: EditRows;
  muscles?: ReadonlyMap<string, MuscleSet>;
  repRanges: boolean;
}

function BlockCardBody({
  block,
  index,
  readOnly,
  editing,
  invalid,
  onToggleEdit,
  onRemove,
  onNoteChange,
  editRows,
  muscles,
  repRanges,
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
      <div className="flex flex-col gap-2 pl-0 @min-[44rem]:pl-10">
        {block.kind === 'workout' && <NoteLine workout name={block.name} notes={block.notes} readOnly={readOnly} onChange={onNoteChange} />}
        {editing && !readOnly ? (
          <EditableRows block={block} invalid={invalid} editRows={editRows} repRanges={repRanges} />
        ) : (
          <SummaryRows block={block} readOnly={readOnly} editRows={editRows} muscles={muscles} />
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
    data: { kind: 'block', key: props.block.key, name: props.block.name },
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
  /** Each exercise id's muscles, to name a row's body parts beside it (the template Day view). */
  muscles?: ReadonlyMap<string, MuscleSet>;
  /** 'keep' for a client's plan: rows keep their plan fields and offer rep ranges. */
  planFields?: PlanFields;
}

/** The lettered block list; also catches a library drop below the last block or into an empty session. */
export default function SessionBlocks({ draft, readOnly, invalid, editingKey, onEditingChange, edit, onBrowse, muscles, planFields = 'drop' }: ListProps) {
  const { t } = useTranslation();
  const { ref, isDropTarget } = useDroppable({
    id: BLOCKS_LIST_ID,
    accept: BLOCK_ACCEPTS.filter((type) => type !== ROW_DRAG),
    disabled: readOnly,
  });
  const editRows: EditRows = (blockKey, update) => edit((current) => editBlockRows(current, blockKey, update, planFields));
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
              onNoteChange={(notes) =>
                edit(
                  (current) => ({
                    ...current,
                    blocks: current.blocks.map((candidate) => (candidate.key === block.key ? { ...candidate, notes } : candidate)),
                  }),
                  `block-note:${block.key}`,
                )
              }
              editRows={editRows}
              muscles={muscles}
              repRanges={planFields === 'keep'}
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
