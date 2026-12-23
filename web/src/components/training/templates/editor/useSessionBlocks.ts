import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TrainingSession } from '@/api/generated';
import { addBlock, editBlockRows, moveBlock, type SessionDraft } from '@/components/training/sessions/editor/sessionEditorModel';
import {
  planSessionDrop,
  type SessionActionsRegistry,
  type SessionViewActions,
} from '@/components/training/templates/editor/template-session-drag';
import {
  MAX_EXERCISES_PER_WORKOUT,
  MAX_WORKOUTS_PER_SESSION,
  type CapReason,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  draftFromSession,
  newBlockFromExercise,
  newBlockFromWorkout,
  replaceSession,
  sessionFromBlocks,
  type ExerciseIds,
} from '@/components/training/templates/editor/templateSessionAdapter';
import type { PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import {
  addExercise as addExerciseToWorkout,
  moveExercise,
  type ExerciseRef,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { useLibraryWorkoutDetailLoader } from '@/hooks/useTrainingTemplatesQueries';
import { refusedKey, usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import type { PlanFields } from '@/components/training/sessions/editor/sessionEditorModel';
import type { WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

/** Registers a session's library actions for the editor shell while mounted. */
export function useRegisterActions(registry: SessionActionsRegistry, sessionId: string, build: () => SessionViewActions, enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const actions = build();
    registry.set(sessionId, actions);
    return () => {
      if (registry.get(sessionId) === actions) {
        registry.delete(sessionId);
      }
    };
  });
}

function useRefuse() {
  const { t } = useTranslation();
  const { texts } = usePlanEditorHost();
  return (reason: CapReason) => useToastStore.getState().addToast(t(refusedKey(reason, texts)), 'error');
}

interface Local {
  /** The block list being edited; numbers stay text here. */
  draft: SessionDraft;
  ids: ExerciseIds;
  /** The session this draft was last derived from or written to. */
  source: TrainingSession;
}

function deriveLocal(session: TrainingSession, planFields: PlanFields): Local {
  const ids: ExerciseIds = new Map();
  return { draft: draftFromSession(session, ids, planFields), ids, source: session };
}

interface BlocksOptions<D extends WeeksDoc> {
  session: TrainingSession;
  edit: PlanEditorState<D>['edit'];
  readOnly: boolean;
  registry: SessionActionsRegistry;
  /** The block a library exercise joins instead of becoming a block of its own (the popup's block in edit mode). */
  exerciseTarget?: () => string | null;
}

/**
 * The block list of a session of the week tree. The block draft is local (one per mounted session) and every change
 * is written back to the document; it is re-derived only when the document's session is not the one last written
 * (undo, redo, another operation). Also registers the session's library actions with the editor shell.
 */
export function useSessionBlocks<D extends WeeksDoc>({ session, edit, readOnly, registry, exerciseTarget }: BlocksOptions<D>) {
  const { planFields, texts } = usePlanEditorHost();
  const refuse = useRefuse();
  const loadWorkout = useLibraryWorkoutDetailLoader();
  const [local, setLocal] = useState<Local>(() => deriveLocal(session, planFields));
  const localRef = useRef(local);
  useEffect(() => {
    localRef.current = local;
  });

  if (session !== local.source) {
    // Not written by this view: rebuild the draft from the document.
    setLocal(deriveLocal(session, planFields));
  }

  function write(nextSession: TrainingSession, nextDraft: SessionDraft, coalesceKey?: string) {
    const next: Local = { ...localRef.current, draft: nextDraft, source: nextSession };
    const sessionId = nextSession.sessionId ?? '';
    // A refused write leaves the draft showing what the document still holds.
    if (!edit((doc) => replaceSession(doc, sessionId, nextSession), coalesceKey)) {
      return;
    }
    localRef.current = next;
    setLocal(next);
  }

  function editDraft(update: (draft: SessionDraft) => SessionDraft, coalesceKey?: string) {
    const current = localRef.current;
    const nextDraft = update(current.draft);
    if (nextDraft === current.draft) {
      return;
    }
    write(sessionFromBlocks(current.source, nextDraft.blocks, current.ids, planFields), nextDraft, coalesceKey === undefined ? undefined : `blocks:${coalesceKey}`);
  }

  async function addWorkout(workoutId: string, at?: number) {
    try {
      const workout = await loadWorkout(workoutId);
      const block = newBlockFromWorkout(workout, localRef.current.ids, planFields);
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
      showApiError(error, texts.addFailed);
    }
  }

  function addExercise(ref: ExerciseRef, at?: number) {
    const targetKey = exerciseTarget?.() ?? null;
    const target = targetKey === null ? undefined : localRef.current.draft.blocks.find((block) => block.key === targetKey);
    if (target) {
      if (target.exercises.length >= MAX_EXERCISES_PER_WORKOUT) {
        refuse('workoutExercises');
        return;
      }
      // Joins the edited block at its end, whatever block or row the drop landed on.
      editDraft((current) => editBlockRows(current, target.key, (view) => addExerciseToWorkout(view, ref), planFields));
      return;
    }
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
        editDraft((current) => editBlockRows(current, plan.blockKey, (view) => moveExercise(view, plan.from, plan.to), planFields));
        return;
      case 'replaceWithLibrarySession':
      case 'none':
        return;
    }
  }

  function setNote(notes: string) {
    const current = localRef.current;
    write({ ...current.source, notes: notes === '' ? undefined : notes }, current.draft, `note:${session.sessionId}`);
  }

  useRegisterActions(
    registry,
    session.sessionId ?? '',
    () => ({
      addWorkout: (workoutId) => void addWorkout(workoutId),
      addExercise: (ref) => addExercise(ref),
      addLibrarySession: () => false,
      drop,
    }),
    !readOnly,
  );

  return { draft: local.draft, editDraft, setNote };
}

