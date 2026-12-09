import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { Plus, StickyNote } from 'lucide-react';
import type { TrainingSession } from '@/api/generated';
import SessionBlocks from '@/components/training/sessions/editor/SessionBlocks';
import { addBlock, editBlockRows, moveBlock, type SessionBlock, type SessionDraft } from '@/components/training/sessions/editor/sessionEditorModel';
import {
  SESSION_EMPTY_ACCEPTS,
  SESSION_EMPTY_DROP_ID,
  planSessionDrop,
  type SessionViewActions,
} from '@/components/training/templates/editor/template-session-drag';
import {
  MAX_EXERCISES_PER_WORKOUT,
  MAX_SESSION_NAME_LENGTH,
  MAX_WORKOUTS_PER_SESSION,
  sessionFromLibrary,
  type CapReason,
  type SessionDraftTarget,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  draftFromSession,
  newBlockFromExercise,
  newBlockFromWorkout,
  replaceSession,
  sessionFromBlocks,
  type ExerciseIds,
} from '@/components/training/templates/editor/templateSessionAdapter';
import type { TemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { moveExercise, type ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useLibrarySessionLoader, useLibraryWorkoutDetailLoader } from '@/hooks/useTrainingTemplatesQueries';
import { showApiError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast';

const NO_INVALID: ReadonlySet<string> = new Set<string>();
const MAX_NOTE_LENGTH = 1000;

/** Registers the view's library actions for the editor shell while mounted. */
function useRegisterActions(actionsRef: RefObject<SessionViewActions | null>, build: () => SessionViewActions, enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const actions = build();
    actionsRef.current = actions;
    return () => {
      if (actionsRef.current === actions) {
        actionsRef.current = null;
      }
    };
  });
}

function useRefuse() {
  const { t } = useTranslation();
  return (reason: CapReason) => useToastStore.getState().addToast(t(`trainingTemplates.editor.refused.${reason}`), 'error');
}

interface OpenProps {
  session: TrainingSession;
  edit: TemplateEditorState['edit'];
  readOnly: boolean;
  actionsRef: RefObject<SessionViewActions | null>;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

interface Local {
  /** The block list being edited; numbers stay text here. */
  draft: SessionDraft;
  ids: ExerciseIds;
  /** The session this draft was last derived from or written to. */
  source: TrainingSession;
}

function deriveLocal(session: TrainingSession): Local {
  const ids: ExerciseIds = new Map();
  return { draft: draftFromSession(session, ids), ids, source: session };
}

/**
 * The blocks and note of a session of the week tree. The block draft is local (one per mounted session) and every change
 * is written back to the document; it is re-derived only when the document's session is not the one last written
 * (undo, redo, another operation).
 */
export function OpenSessionBody({ session, edit, readOnly, actionsRef, onBrowse }: OpenProps) {
  const { t } = useTranslation();
  const refuse = useRefuse();
  const loadWorkout = useLibraryWorkoutDetailLoader();
  const [local, setLocal] = useState<Local>(() => deriveLocal(session));
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const localRef = useRef(local);
  useEffect(() => {
    localRef.current = local;
  });

  if (session !== local.source) {
    // Not written by this view: rebuild the draft from the document.
    setLocal(deriveLocal(session));
  }

  function write(nextSession: TrainingSession, nextDraft: SessionDraft, coalesceKey?: string) {
    const next: Local = { ...localRef.current, draft: nextDraft, source: nextSession };
    localRef.current = next;
    setLocal(next);
    const sessionId = nextSession.sessionId ?? '';
    edit((doc) => replaceSession(doc, sessionId, nextSession), coalesceKey);
  }

  function editDraft(update: (draft: SessionDraft) => SessionDraft, coalesceKey?: string) {
    const current = localRef.current;
    const nextDraft = update(current.draft);
    if (nextDraft === current.draft) {
      return;
    }
    write(sessionFromBlocks(current.source, nextDraft.blocks, current.ids), nextDraft, coalesceKey === undefined ? undefined : `blocks:${coalesceKey}`);
  }

  async function addWorkout(workoutId: string, at?: number) {
    try {
      const workout = await loadWorkout(workoutId);
      const block = newBlockFromWorkout(workout, localRef.current.ids);
      const { draft } = localRef.current;
      if (draft.blocks.filter((candidate) => candidate.kind === 'workout').length >= MAX_WORKOUTS_PER_SESSION) {
        refuse('sessionWorkouts');
        return;
      }
      if (block.exercises.length > MAX_EXERCISES_PER_WORKOUT) {
        refuse('workoutExercises');
        return;
      }
      editDraft((current) => addBlock(current, block, at));
    } catch (error) {
      showApiError(error, 'trainingTemplates.editor.errors.addFailed');
    }
  }

  function addExercise(ref: ExerciseRef, at?: number) {
    const block = newBlockFromExercise(ref, localRef.current.ids);
    editDraft((current) => addBlock(current, block, at));
  }

  function drop(sourceData: unknown, targetId: unknown) {
    const plan = planSessionDrop(localRef.current.draft.blocks, sourceData, targetId);
    switch (plan.kind) {
      case 'addWorkout':
        void addWorkout(plan.workoutId, plan.at);
        return;
      case 'addExercise':
        addExercise(plan.ref, plan.at);
        return;
      case 'moveBlock':
        editDraft((current) => moveBlock(current, plan.from, plan.to));
        return;
      case 'moveRow':
        editDraft((current) => editBlockRows(current, plan.blockKey, (view) => moveExercise(view, plan.from, plan.to)));
        return;
      case 'replaceWithLibrarySession':
      case 'none':
        return;
    }
  }

  useRegisterActions(
    actionsRef,
    () => ({
      addWorkout: (workoutId) => void addWorkout(workoutId),
      addExercise: (ref) => addExercise(ref),
      addLibrarySession: () => false,
      drop,
    }),
    !readOnly,
  );

  return (
    <div className="flex flex-col gap-3.5">
      <SessionBlocks
        draft={local.draft}
        readOnly={readOnly}
        invalid={NO_INVALID}
        editingKey={editingKey}
        onEditingChange={setEditingKey}
        edit={editDraft}
        onBrowse={onBrowse}
      />
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-card px-3.5 py-2.5">
        <StickyNote className="mt-1.5 size-4 shrink-0 text-training" aria-hidden="true" />
        <Label htmlFor="template-session-note" className="sr-only">
          {t('trainingTemplates.editor.sessionView.note')}
        </Label>
        <Textarea
          id="template-session-note"
          rows={1}
          value={session.notes ?? ''}
          maxLength={MAX_NOTE_LENGTH}
          disabled={readOnly}
          placeholder={t('trainingTemplates.editor.sessionView.notePlaceholder')}
          className="min-h-0 resize-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
          onChange={(event) => {
            const notes = event.target.value;
            const current = localRef.current;
            write({ ...current.source, notes: notes === '' ? undefined : notes }, current.draft, `note:${session.sessionId}`);
          }}
        />
      </div>
    </div>
  );
}

interface CustomProps {
  target: SessionDraftTarget;
  state: TemplateEditorState;
  actionsRef: RefObject<SessionViewActions | null>;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

/** The board's "new session": a required name and an empty drop zone. The first block puts the session into the week. */
export function CustomSessionBody({ target, state, actionsRef, onBrowse }: CustomProps) {
  const { t } = useTranslation();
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
    state.commitDraft(sessionFromBlocks({ sessionId: target.sessionId, name: trimmed, order: 1, workouts: [], standaloneExercises: [] }, [block], ids));
  }

  async function addWorkout(workoutId: string) {
    if (requireName() === undefined) {
      return;
    }
    try {
      const ids: ExerciseIds = new Map();
      place(newBlockFromWorkout(await loadWorkout(workoutId), ids), ids);
    } catch (error) {
      showApiError(error, 'trainingTemplates.editor.errors.addFailed');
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
      state.commitDraft(sessionFromLibrary(detail));
    } catch (error) {
      showApiError(error, 'trainingTemplates.editor.errors.addFailed');
    }
  }

  useRegisterActions(
    actionsRef,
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
