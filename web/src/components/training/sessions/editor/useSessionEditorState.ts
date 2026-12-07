import { useCallback, useMemo, useReducer } from 'react';
import {
  editorReducer,
  initialState,
  sessionSignature,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';

export interface SessionEditorState {
  doc: SessionDraft;
  /** True when the draft differs from the last saved version. */
  dirty: boolean;
  /** The last saved version's blocks, to tell whether the server's duration still describes them. */
  baseline: SessionDraft;
  canUndo: boolean;
  canRedo: boolean;
  /** Applies a change as one undo step, or merges it into the previous step when `coalesceKey` repeats. */
  edit: (update: (doc: SessionDraft) => SessionDraft, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Records a successful save: `saved` is the server's copy, `sent` the draft that was sent. */
  markSaved: (saved: SessionDraft, sent: SessionDraft) => void;
}

/** Local editing state for a session draft: a capped snapshot undo stack and the last saved version. */
export function useSessionEditorState(initial: SessionDraft): SessionEditorState {
  const [state, dispatch] = useReducer(editorReducer, initial, initialState);
  const dirty = useMemo(() => sessionSignature(state.doc) !== state.baselineSignature, [state.doc, state.baselineSignature]);

  const edit = useCallback<SessionEditorState['edit']>((update, coalesceKey) => {
    dispatch({ type: 'edit', update, coalesceKey: coalesceKey ?? null });
  }, []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const markSaved = useCallback<SessionEditorState['markSaved']>((saved, sent) => {
    dispatch({ type: 'saved', baseline: saved, sent });
  }, []);

  return {
    doc: state.doc,
    dirty,
    baseline: state.baseline,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    edit,
    undo,
    redo,
    markSaved,
  };
}
