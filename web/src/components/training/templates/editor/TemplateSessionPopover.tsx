import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { ArrowRight, Check, Copy, GripVertical, Pencil, Plus, Timer, Trash2, X } from 'lucide-react';
import { WorkoutFormat, type TrainingSession } from '@/api/generated';
import { BLOCK_ACCEPTS, BLOCK_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import {
  blockLetter,
  blockMinutes,
  blockView,
  editBlockRows,
  estimateMinutes,
  summarizeSession,
  type SessionBlock,
} from '@/components/training/sessions/editor/sessionEditorModel';
import type { MuscleSet } from '@/components/training/sessions/editor/sessionEditorModel';
import { ExerciseThumb } from '@/components/training/workouts/editor/ExerciseCell';
import {
  plansSets,
  removeExercise,
  setIssues,
  setPath,
  type DraftExercise,
  type DraftSet,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import SetMessages from '@/components/training/workouts/editor/SetMessages';
import { MEASURE_TARGET } from '@/components/training/workouts/workoutFormatModel';
import {
  MAX_POPUP_SETS,
  setOnAllSets,
  setSetCount,
  setsAgree,
  type SharedField,
} from '@/components/training/templates/editor/popoverBlockEdit';
import { Input } from '@/components/ui/input';
import RowMuscles from '@/components/training/sessions/editor/RowMuscles';
import { useExerciseMuscles } from '@/components/training/sessions/editor/useSessionBodyParts';
import {
  SESSION_POPOVER_ACCEPTS,
  SESSION_POPOVER_DROP_ID,
  type SessionActionsRegistry,
} from '@/components/training/templates/editor/template-session-drag';
import type { PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import { isSessionLocked, usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import type { WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { useSessionBlocks } from '@/components/training/templates/editor/useSessionBlocks';
import TemplateTimeFigure from '@/components/training/templates/editor/TemplateTimeFigure';
import TemplateSessionNameField from '@/components/training/templates/editor/TemplateSessionNameField';
import { useTemplateSessionActions } from '@/components/training/templates/editor/useTemplateSessionActions';
import { ROW_DRAG } from '@/components/training/workouts/editor/workout-editor-drag';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { rowFigures } from '@/components/training/sessions/editor/sessionRowFigures';
import { Label } from '@/components/ui/label';
import { FORMAT_COLORS } from '@/constants/training';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const MAX_NOTE_LENGTH = 1000;
const NO_COPIES: never[] = [];

interface RowProps {
  block: SessionBlock;
  index: number;
  readOnly: boolean;
  /** Each library exercise's body parts, by exercise id. */
  muscles: ReadonlyMap<string, MuscleSet>;
  /** Whether the block's rows are open for editing in place. */
  editing: boolean;
  onEdit: () => void;
  onRemove: () => void;
  /** Applies an edit to the block's rows; one coalesce key makes a run of typing one undo step. */
  editRows: (update: (view: WorkoutDraft) => WorkoutDraft, coalesceKey?: string) => void;
  /** Opens the block in the Day view, for what the popup does not edit (values per set). */
  onOpenDay: () => void;
}

const ICON_BUTTON =
  'flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50';
const NUMBER_INPUT = 'h-8 w-14 px-1 text-center text-copy tabular-nums';

interface EditRowProps {
  exercise: DraftExercise;
  view: WorkoutDraft;
  coalescePrefix: string;
  editRows: RowProps['editRows'];
  onOpenDay: () => void;
}

/** One exercise of a block in edit mode: sets, target and weight as one value each for all its sets, and remove. */
function EditRow({ exercise, view, coalescePrefix, editRows, onOpenDay }: EditRowProps) {
  const { t } = useTranslation();
  const name = exercise.exerciseName;
  const target = MEASURE_TARGET[exercise.movementType];
  // Tabata rows plan no target; the rest edit their first set's numbers, written to every set.
  const hasTarget = view.format !== WorkoutFormat.Tabata;
  const multi = plansSets(view);
  const first = exercise.sets[0];
  const agree = setsAgree(exercise, [target, 'weightKg']);
  const unit = t(`trainingTemplates.editor.popover.edit.unit.${target}`);

  const refused = new Set(exercise.sets.flatMap((set) => setIssues(exercise, set)).map((issue) => issue.path));
  const bad = (...fields: (keyof DraftSet)[]) => exercise.sets.some((set) => fields.some((field) => refused.has(setPath(exercise.key, set.key, field))));

  function setField(field: SharedField, value: string) {
    editRows((current) => setOnAllSets(current, exercise.key, field, value), `${coalescePrefix}:${exercise.key}:${field}`);
  }

  return (
    <li data-testid="popover-edit-exercise" className="col-span-full flex flex-col gap-1 border-t border-line py-2 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ExerciseThumb />
        <span className="min-w-0 flex-1 font-semibold text-ink">{name}</span>
        {hasTarget && (
          <div className="flex items-center gap-1.5 text-copy text-muted-foreground">
            {multi && (
              <>
                <select
                  aria-label={t('trainingTemplates.editor.popover.edit.sets', { name })}
                  value={exercise.sets.length}
                  onChange={(event) => editRows((current) => setSetCount(current, exercise.key, Number(event.target.value)))}
                  className="h-8 cursor-pointer rounded-md border border-input bg-transparent px-1 text-copy text-ink tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {Array.from({ length: Math.max(MAX_POPUP_SETS, exercise.sets.length) }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true">×</span>
              </>
            )}
            <Input
              inputMode="numeric"
              aria-label={t(`trainingTemplates.editor.popover.edit.${target}`, { name })}
              value={first?.[target] ?? ''}
              aria-invalid={bad(target, ...(target === 'reps' ? (['repsMax'] as const) : []))}
              onChange={(event) => setField(target, event.target.value)}
              className={NUMBER_INPUT}
            />
            <span>{unit}</span>
            <Input
              inputMode="decimal"
              aria-label={t('trainingTemplates.editor.popover.edit.weightKg', { name })}
              value={first?.weightKg ?? ''}
              aria-invalid={bad('weightKg')}
              onChange={(event) => setField('weightKg', event.target.value)}
              className={cn(NUMBER_INPUT, 'ml-1.5')}
            />
            <span>{t('trainingTemplates.editor.popover.edit.unit.weightKg')}</span>
          </div>
        )}
        <button
          type="button"
          aria-label={t('trainingTemplates.editor.popover.edit.remove', { name })}
          title={t('trainingTemplates.editor.popover.edit.remove', { name })}
          onClick={() => editRows((current) => removeExercise(current, exercise.key))}
          className={ICON_BUTTON}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
      {hasTarget && <SetMessages exercise={exercise} sets={exercise.sets} />}
      {hasTarget && !agree && (
        <p className="text-meta text-muted-foreground">
          {t('trainingTemplates.editor.popover.edit.differs')}{' '}
          <button type="button" onClick={onOpenDay} className="cursor-pointer font-semibold text-ink underline-offset-2 hover:underline">
            {t('trainingTemplates.editor.popover.edit.perSet')}
          </button>
        </p>
      )}
    </li>
  );
}

interface SortableState {
  ref: (element: Element | null) => void;
  handleRef: (element: Element | null) => void;
  isDragging: boolean;
  isDropTarget: boolean;
}

function BlockRowBody({
  block,
  index,
  readOnly,
  muscles,
  editing,
  onEdit,
  onRemove,
  editRows,
  onOpenDay,
  sortable,
}: RowProps & { sortable: SortableState | null }) {
  const { t } = useTranslation();
  const letter = blockLetter(index);
  const color = FORMAT_COLORS[block.format];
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
        // Header on the first line; the exercise rows below span the full width, so "2 × 45 s" never breaks.
        'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-t border-line py-3 first:border-t-0',
        sortable?.isDragging && 'opacity-50',
        sortable?.isDropTarget && !sortable.isDragging && 'border-t-2 border-t-ink',
      )}
    >
      <div className="flex items-start gap-3">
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
      </div>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 pt-1.5">
        <span className="font-display text-copy font-semibold text-ink">{block.name}</span>
        <span className="text-body text-muted-foreground">{kind}</span>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <WorkoutFormatChip workout={{ format: block.format, formatConfig: block.formatConfig }} />
        <span className="text-copy whitespace-nowrap text-muted-foreground">{t('sessionsPage.editor.header.approx', { count: blockMinutes(block) })}</span>
        {!readOnly && (
          <>
            {editing ? (
              <button
                type="button"
                aria-label={t('trainingTemplates.editor.popover.edit.doneLabel', { letter })}
                onClick={onEdit}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-ink px-2.5 text-copy font-semibold text-primary-foreground outline-none hover:bg-ink/90 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Check className="size-4" aria-hidden="true" />
                {t('trainingTemplates.editor.popover.edit.done')}
              </button>
            ) : (
              <button
                type="button"
                aria-label={t('sessionsPage.editor.blocks.edit', { letter })}
                title={t('sessionsPage.editor.blocks.edit', { letter })}
                onClick={onEdit}
                className={ICON_BUTTON}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              aria-label={t('sessionsPage.editor.blocks.remove', { letter })}
              title={t('sessionsPage.editor.blocks.remove', { letter })}
              onClick={onRemove}
              className={ICON_BUTTON}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {/* The Day view's rows across the block's full width: figure (weight and rest under it), tile, name, body parts.
          One grid, so the figure column fits the block's widest figure. Notes stay in the Day view, where they are edited. */}
      {editing && (
        <div className="col-span-full flex flex-col gap-2 pl-8">
          <ul aria-label={t('trainingTemplates.editor.popover.edit.rows', { letter })} className="flex flex-col">
            {block.exercises.map((exercise) => (
              <EditRow
                key={exercise.key}
                exercise={exercise}
                view={blockView(block)}
                coalescePrefix={block.key}
                editRows={editRows}
                onOpenDay={onOpenDay}
              />
            ))}
          </ul>
          {/* Every library exercise dropped on the popup, or added with +, joins this block while it is edited. */}
          <p className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-line px-3 py-2 text-center text-body text-muted-foreground">
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            {t('trainingTemplates.editor.popover.edit.drop')}
          </p>
        </div>
      )}
      <ul
        className={cn(
          'col-span-full grid grid-cols-[max-content_auto_minmax(0,1fr)_auto] gap-x-3',
          editing && 'hidden',
          // Rows start under the block letter, past the drag handle (size-5 plus gap-3), as in the Day view.
          !readOnly && 'pl-8',
        )}
      >
        {block.exercises.map((exercise) => {
          const { lead, weight, rest } = rowFigures(exercise, block.format, t);
          const rowMuscles = exercise.exerciseExternalId ? muscles.get(exercise.exerciseExternalId) : undefined;
          return (
            <li
              key={exercise.key}
              data-testid="popover-exercise"
              className="col-span-full grid grid-cols-subgrid items-center border-t border-line py-2 text-copy first:border-t-0"
            >
              {/* Weight and rest on small lines under the figure, so they stay in the figure column, never past the chips. */}
              <span className="flex flex-col whitespace-nowrap tabular-nums">
                <span className="font-bold" style={{ color }}>
                  {lead}
                </span>
                {weight && <span className="text-meta text-muted-foreground">{weight}</span>}
                {rest && <span className="text-meta text-muted-foreground">{rest}</span>}
              </span>
              <ExerciseThumb />
              <span className="min-w-0 font-semibold text-ink">{exercise.exerciseName}</span>
              {rowMuscles && <RowMuscles muscles={rowMuscles} className="col-start-4 max-w-56 justify-end" />}
            </li>
          );
        })}
      </ul>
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
    data: { kind: 'block', key: props.block.key, name: props.block.name },
  });
  return <BlockRowBody {...props} sortable={sortable} />;
}

function BlockRow(props: RowProps) {
  return props.readOnly ? <BlockRowBody {...props} sortable={null} /> : <SortableBlockRow {...props} />;
}

interface Props<D extends WeeksDoc> {
  session: TrainingSession;
  weekNumber: number;
  dayOfWeek: number;
  state: PlanEditorState<D>;
  readOnly: boolean;
  registry: SessionActionsRegistry;
  onClose: () => void;
}

/** The host's view of a locked session, else the editable popover. */
export default function TemplateSessionPopover<D extends WeeksDoc>(props: Props<D>) {
  const { decor } = usePlanEditorHost();
  const sessionId = props.session.sessionId ?? '';
  const locked = decor?.popup(sessionId, props.onClose, () => props.state.openDayOf(sessionId));
  return locked ?? <EditablePopover {...props} />;
}

/** The body of the session popover on the Program grid: blocks as text, a drop zone, a summary, the client note, copy to weeks and links. */
function EditablePopover<D extends WeeksDoc>({
  session,
  weekNumber,
  dayOfWeek,
  state,
  readOnly: editorReadOnly,
  registry,
  onClose,
}: Props<D>) {
  const { planFields, locks } = usePlanEditorHost();
  const readOnly = editorReadOnly || isSessionLocked(locks, session.sessionId, weekNumber, dayOfWeek);
  const { t } = useTranslation();
  const sessionId = session.sessionId ?? '';
  // The block whose rows are open for editing; library exercises join it meanwhile.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const { draft, editDraft, setNote } = useSessionBlocks({
    session,
    edit: state.edit,
    readOnly,
    registry,
    exerciseTarget: () => editingKey,
  });
  const actions = useTemplateSessionActions(state, session);
  const [chosen, setChosen] = useState<number[]>([]);
  const { ref: dropRef, isDropTarget } = useDroppable({ id: SESSION_POPOVER_DROP_ID, accept: SESSION_POPOVER_ACCEPTS, disabled: readOnly });
  const muscles = useExerciseMuscles(draft, NO_COPIES);
  const summary = useMemo(() => summarizeSession(draft), [draft]);
  const minutes = estimateMinutes(draft.blocks);
  const shortDay = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  const longDay = t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);
  const weekNumbers = state.doc.weeks.map((week) => week.weekNumber ?? 0).filter((number) => !locks.day?.(number, dayOfWeek));
  const noteId = `popover-note-${sessionId}`;

  function toggleWeek(week: number) {
    setChosen((current) => (current.includes(week) ? current.filter((candidate) => candidate !== week) : [...current, week]));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body text-muted-foreground">{t('trainingTemplates.editor.sessionView.dayWeek', { day: shortDay, week: weekNumber })}</span>
          {!readOnly ? (
            <TemplateSessionNameField
              className="mt-2.5 mb-1"
              name={session.name ?? ''}
              isNew={state.namingSessionId === sessionId}
              onChange={(name) => state.renameSession(sessionId, name)}
            />
          ) : (
            <h2 className="font-display text-panel-title font-semibold text-ink">
              {t('trainingTemplates.editor.popover.title', { name: session.name ?? '', minutes })}
            </h2>
          )}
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
              muscles={muscles}
              editing={!readOnly && editingKey === block.key}
              onEdit={() => setEditingKey((current) => (current === block.key ? null : block.key))}
              onRemove={() => editDraft((current) => ({ ...current, blocks: current.blocks.filter((candidate) => candidate.key !== block.key) }))}
              editRows={(update, coalesceKey) =>
                editDraft((current) => editBlockRows(current, block.key, update, planFields), coalesceKey === undefined ? undefined : `rows:${coalesceKey}`)
              }
              onOpenDay={() => state.openDayOf(sessionId, index)}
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

      {/* Like the Day total card: time as the main figure, then the counts. Body parts are on each exercise row. */}
      <section
        data-testid="popover-summary"
        aria-label={t('trainingTemplates.editor.popover.summary')}
        className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl border border-line px-4 py-2.5 text-body"
      >
        <TemplateTimeFigure total={minutes} />
        <span className="text-muted-foreground">
          {t('trainingTemplates.editor.popover.blockCount', { count: summary.blocks })}
          {' · '}
          {t('trainingTemplates.editor.popover.exerciseCount', { count: summary.exercises })}
        </span>
      </section>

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
        {/* A session taken from the library is already there: nothing to save. */}
        {!readOnly && !session.sourceSessionTemplateId ? (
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
