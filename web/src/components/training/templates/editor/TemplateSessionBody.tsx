import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { Plus, StickyNote } from 'lucide-react';
import type { TrainingSession } from '@/api/generated';
import SessionBlocks from '@/components/training/sessions/editor/SessionBlocks';
import { useExerciseMuscles } from '@/components/training/sessions/editor/useSessionBodyParts';
import type { SessionBlock } from '@/components/training/sessions/editor/sessionEditorModel';
import {
  SESSION_EMPTY_ACCEPTS,
  SESSION_EMPTY_DROP_ID,
  planSessionDrop,
  type SessionActionsRegistry,
} from '@/components/training/templates/editor/template-session-drag';
import {
  MAX_SESSION_NAME_LENGTH,
  repRangeIssuePaths,
  sessionFromLibrary,
  type SessionDraftTarget,
  type WeeksDoc,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  newBlockFromExercise,
  newBlockFromWorkout,
  sessionFromBlocks,
  type ExerciseIds,
} from '@/components/training/templates/editor/templateSessionAdapter';
import type { PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import { useRegisterActions, useSessionBlocks } from '@/components/training/templates/editor/useSessionBlocks';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useLibrarySessionLoader, useLibraryWorkoutDetailLoader } from '@/hooks/useTrainingTemplatesQueries';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { showApiError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast';

const NO_INVALID: ReadonlySet<string> = new Set<string>();
const NO_COPIES: never[] = [];
const MAX_NOTE_LENGTH = 1000;

interface OpenProps<D extends WeeksDoc> {
  session: TrainingSession;
  edit: PlanEditorState<D>['edit'];
  readOnly: boolean;
  registry: SessionActionsRegistry;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
  /** Opens this block (by index) in edit mode once, then reports back. */
  autoEditIndex?: number;
  onAutoEditDone?: () => void;
}

/** The blocks and note of a session of the week tree, as one panel of the Day view shows them. */
export function OpenSessionBody<D extends WeeksDoc>({ session, edit, readOnly, registry, onBrowse, autoEditIndex, onAutoEditDone }: OpenProps<D>) {
  const { t } = useTranslation();
  const { planFields } = usePlanEditorHost();
  const { draft, editDraft, setNote } = useSessionBlocks({ session, edit, readOnly, registry });
  const muscles = useExerciseMuscles(draft, NO_COPIES);
  // Only a kept rep range can be edited, and so be wrong.
  const invalid = planFields === 'keep' ? new Set(draft.blocks.flatMap(repRangeIssuePaths)) : NO_INVALID;
  // The popover's edit icon opens its block in edit mode once, on mount.
  const [editingKey, setEditingKey] = useState<string | null>(() => (autoEditIndex === undefined ? null : (draft.blocks[autoEditIndex]?.key ?? null)));
  useEffect(() => {
    if (autoEditIndex !== undefined) {
      onAutoEditDone?.();
    }
  }, [autoEditIndex, onAutoEditDone]);

  const noteId = `template-session-note-${session.sessionId ?? ''}`;
  return (
    <div className="flex flex-col gap-3">
      <SessionBlocks
        draft={draft}
        readOnly={readOnly}
        invalid={invalid}
        planFields={planFields}
        editingKey={editingKey}
        onEditingChange={setEditingKey}
        edit={editDraft}
        onBrowse={onBrowse}
        muscles={muscles}
      />
      {(!readOnly || (session.notes ?? '') !== '') && (
        <div
          // relative: the sr-only label is absolute; without a positioned box here it is placed against the page and stretches it.
          className="relative flex items-start gap-2.5 rounded-xl border border-line bg-card px-3.5 py-2.5">
          <StickyNote className="mt-1.5 size-4 shrink-0 text-training" aria-hidden="true" />
          <Label htmlFor={noteId} className="sr-only">
            {t('trainingTemplates.editor.sessionView.note')}
          </Label>
          <Textarea
            id={noteId}
            rows={1}
            value={session.notes ?? ''}
            maxLength={MAX_NOTE_LENGTH}
            disabled={readOnly}
            placeholder={t('trainingTemplates.editor.sessionView.notePlaceholder')}
            className="min-h-0 resize-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      )}
    </div>
  );
}

interface CustomProps<D extends WeeksDoc> {
  target: SessionDraftTarget;
  state: PlanEditorState<D>;
  registry: SessionActionsRegistry;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

/** The Day view's "new session": a required name and an empty drop zone. The first block puts the session into the week. */
export function CustomSessionBody<D extends WeeksDoc>({ target, state, registry, onBrowse }: CustomProps<D>) {
  const { t } = useTranslation();
  const { planFields, texts } = usePlanEditorHost();
  const loadWorkout = useLibraryWorkoutDetailLoader();
  const loadSession = useLibrarySessionLoader();
  const [name, setName] = useState('');
  const [required, setRequired] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameValue = useRef(name);
  useEffect(() => {
    nameValue.current = name;
  });
  const { ref, isDropTarget } = useDroppable({ id: SESSION_EMPTY_DROP_ID, accept: SESSION_EMPTY_ACCEPTS });

  /** The trimmed name, or undefined after flagging the field as required. */
  function requireName(): string | undefined {
    const trimmed = nameValue.current.trim();
    if (trimmed === '') {
      setRequired(true);
      nameRef.current?.focus();
      useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.nameFirst'), 'error');
      return undefined;
    }
    return trimmed;
  }

  function place(block: SessionBlock, ids: ExerciseIds) {
    const trimmed = requireName();
    if (trimmed === undefined) {
      return;
    }
    state.commitDraft(sessionFromBlocks({ sessionId: target.sessionId, name: trimmed, order: 1, workouts: [], standaloneExercises: [] }, [block], ids, planFields));
  }

  async function addWorkout(workoutId: string) {
    if (requireName() === undefined) {
      return;
    }
    try {
      const ids: ExerciseIds = new Map();
      place(newBlockFromWorkout(await loadWorkout(workoutId), ids, planFields), ids);
    } catch (error) {
      showApiError(error, texts.addFailed);
    }
  }

  function addExercise(ref: ExerciseRef) {
    const ids: ExerciseIds = new Map();
    place(newBlockFromExercise(ref, ids), ids);
  }

  /** A saved session replaces this empty one: its name and blocks come with it. */
  async function replaceWithSession(templateId: string) {
    try {
      const detail = await loadSession(templateId);
      state.commitDraft(sessionFromLibrary(detail, planFields));
    } catch (error) {
      showApiError(error, texts.addFailed);
    }
  }

  useRegisterActions(
    registry,
    target.sessionId,
    () => ({
      addWorkout: (workoutId) => void addWorkout(workoutId),
      addExercise,
      addLibrarySession: (templateId) => {
        void replaceWithSession(templateId);
        return true;
      },
      drop: (sourceData, targetId) => {
        const plan = planSessionDrop([], sourceData, targetId);
        if (plan.kind === 'addWorkout') {
          void addWorkout(plan.workoutId);
        } else if (plan.kind === 'addExercise') {
          addExercise(plan.ref);
        } else if (plan.kind === 'replaceWithLibrarySession') {
          void replaceWithSession(plan.templateId);
        }
      },
    }),
    true,
  );

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex max-w-md flex-col gap-1.5">
        <Label htmlFor="template-session-name">
          {t('trainingTemplates.editor.sessionView.name')} <span className="text-destructive">*</span>
        </Label>
        <Input
          id="template-session-name"
          ref={nameRef}
          value={name}
          maxLength={MAX_SESSION_NAME_LENGTH}
          required
          aria-invalid={required && name.trim() === ''}
          placeholder={t('trainingTemplates.editor.sessionView.namePlaceholder')}
          className="h-9.5 text-copy font-semibold"
          onChange={(event) => setName(event.target.value)}
        />
        {required && name.trim() === '' && <p className="text-meta text-destructive">{t('trainingTemplates.editor.sessionView.nameRequired')}</p>}
      </div>
      <div
        ref={ref}
        data-testid="template-session-empty"
        className={cn(
          'flex min-h-72 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center',
          isDropTarget ? 'border-training bg-training-soft' : 'border-training/60',
        )}
      >
        <Plus className="size-5 text-training" aria-hidden="true" />
        <h2 className="font-display text-auth-title font-semibold text-training">{t('trainingTemplates.editor.sessionView.emptyTitle')}</h2>
        <p className="max-w-lg text-copy text-muted-foreground">{t('trainingTemplates.editor.sessionView.emptyBody')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onBrowse('workouts')}
            className="rounded-full border border-line bg-card px-3 py-1 text-body font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {t('sessionsPage.editor.empty.browseWorkouts')}
          </button>
          <button
            type="button"
            onClick={() => onBrowse('exercises')}
            className="rounded-full border border-line bg-card px-3 py-1 text-body font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {t('sessionsPage.editor.empty.browseExercises')}
          </button>
        </div>
      </div>
    </div>
  );
}
