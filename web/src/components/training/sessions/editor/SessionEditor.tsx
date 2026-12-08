import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Feedback, KeyboardSensor, PointerSensor } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { Info, Layers } from 'lucide-react';
import type { SessionTemplateDetailResponse } from '@/api/generated';
import { sidePanelStartsOpen } from '@/hooks/useSidePanelStartsOpen';
import EditorSidePanel,{ type EditorSideTabDef } from '@/components/editor/EditorSidePanel';
import { dragActivationConstraints } from '@/components/forms/builder/form-builder-drag';
import SessionAttentionBanner from '@/components/training/sessions/editor/SessionAttentionBanner';
import SessionBlocks from '@/components/training/sessions/editor/SessionBlocks';
import SessionEditorHeader from '@/components/training/sessions/editor/SessionEditorHeader';
import SessionInfoPanel from '@/components/training/sessions/editor/SessionInfoPanel';
import SessionLibraryPanel, { type LibraryTab } from '@/components/training/sessions/editor/SessionLibraryPanel';
import { BLOCKS_LIST_ID, readBlockDrag, readWorkoutDrag } from '@/components/training/sessions/editor/session-editor-drag';
import { CONFLICT_CODE, PRIVATE_CONTENT_CODE, errorCodes, privateContentOf } from '@/components/training/sessions/editor/sessionEditorErrors';
import {
  addBlock,
  blockFromExercise,
  blockFromWorkout,
  blocksSignature,
  buildUpdateRequest,
  draftFromDetail,
  editBlockRows,
  estimateMinutes,
  moveBlock,
  overrideMinutes,
  validateSession,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { useSessionEditorState } from '@/components/training/sessions/editor/useSessionEditorState';
import { WorkoutLeaveDialog } from '@/components/training/workouts/editor/WorkoutEditorHeader';
import { readLibraryDrag, readRowDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import { moveExercise, type ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import { Button } from '@/components/ui/button';
import { useCopySession, useDismissSessionAttention, useLibraryWorkoutLoader, useUpdateSession } from '@/hooks/useSessionsQueries';
import { useUnsavedChangesBlocker } from '@/hooks/useUnsavedChangesBlocker';
import { showApiError } from '@/lib/api-errors';

type SideTab = 'info' | 'library';

const DRAG_SENSORS = [PointerSensor.configure({ activationConstraints: dragActivationConstraints }), KeyboardSensor];

interface Props {
  session: SessionTemplateDetailResponse;
  /** Refetches the server copy and remounts the editor on it, dropping the local edits. */
  onReload: () => void;
}

/** The editor for one loaded session. Mounted once per load, so the draft is local until it is saved. */
export default function SessionEditor({ session, onReload }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const templateId = session.templateId ?? '';
  const readOnly = session.isOwnedByCurrentUser === false;

  const [initial] = useState(() => draftFromDetail(session));
  const state = useSessionEditorState(initial);
  const { doc, dirty: changed, baseline, edit } = state;
  const dirty = !readOnly && changed;
  const [version, setVersion] = useState(session.version ?? 0);
  const [computedMinutes, setComputedMinutes] = useState(session.computedDurationMinutes ?? 0);
  const [showErrors, setShowErrors] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(sidePanelStartsOpen);
  const [sideTab, setSideTab] = useState<SideTab>(() => (!readOnly && initial.blocks.length === 0 ? 'library' : 'info'));
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('workouts');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [addingWorkoutId, setAddingWorkoutId] = useState<string | null>(null);

  const updateMutation = useUpdateSession();
  const copyMutation = useCopySession();
  const dismissAttention = useDismissSessionAttention();
  const loadWorkout = useLibraryWorkoutLoader();

  const issues = useMemo(() => validateSession(doc), [doc]);
  const invalid = useMemo<ReadonlySet<string>>(
    () => (showErrors ? new Set(issues.map((issue) => issue.path)) : new Set<string>()),
    [issues, showErrors],
  );
  const { blocker } = useUnsavedChangesBlocker(dirty);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // The server's minutes describe the saved blocks; once they are edited the editor works the number out itself.
  const blocksEdited = useMemo(() => blocksSignature(doc.blocks) !== blocksSignature(baseline.blocks), [doc.blocks, baseline.blocks]);
  const autoMinutes = blocksEdited ? estimateMinutes(doc.blocks) : computedMinutes;
  const shownMinutes = overrideMinutes(doc) ?? autoMinutes;

  async function addWorkout(workoutId: string, at?: number) {
    setAddingWorkoutId(workoutId);
    try {
      const workout = await loadWorkout(workoutId);
      edit((current) => addBlock(current, blockFromWorkout(workout), at));
    } catch (error) {
      showApiError(error, 'sessionsPage.editor.errors.addWorkoutFailed');
    } finally {
      setAddingWorkoutId(null);
    }
  }

  function addExercise(ref: ExerciseRef, at?: number) {
    edit((current) => addBlock(current, blockFromExercise(ref), at));
  }

  async function save() {
    if (issues.length > 0) {
      setShowErrors(true);
      setSaveError(t(issues[0]?.messageKey ?? 'sessionsPage.editor.errors.saveFailed'));
      return;
    }
    const sent = doc;
    setSaveError(null);
    setShowErrors(false);
    try {
      const saved = await updateMutation.mutateAsync({ templateId, request: buildUpdateRequest(sent, version) });
      setVersion(saved.version ?? version + 1);
      setComputedMinutes(saved.computedDurationMinutes ?? autoMinutes);
      state.markSaved(draftFromDetail(saved), sent);
      setConflict(false);
    } catch (error) {
      const codes = errorCodes(error);
      if (codes.includes(CONFLICT_CODE)) {
        setConflict(true);
        return;
      }
      if (codes.includes(PRIVATE_CONTENT_CODE)) {
        const { workouts, exercises } = privateContentOf(error);
        const parts = [
          workouts.length > 0 ? t('sessionsPage.editor.errors.privateWorkouts', { names: workouts.join(', ') }) : '',
          exercises.length > 0 ? t('sessionsPage.editor.errors.privateExercises', { names: exercises.join(', ') }) : '',
        ].filter(Boolean);
        setSaveError(parts.length > 0 ? `${t('sessionsPage.editor.errors.privateLead')} ${parts.join(' ')}` : t(`apiErrors.${PRIVATE_CONTENT_CODE}`));
        return;
      }
      const known = codes.find((code) => t(`apiErrors.${code}`, { defaultValue: '' }) !== '');
      setSaveError(known ? t(`apiErrors.${known}`) : t('sessionsPage.editor.errors.saveFailed'));
    }
  }

  function copyToMine() {
    copyMutation.mutate(templateId, {
      onSuccess: (copy) => navigate(`/sessions/${copy.templateId}`),
      onError: (error) => showApiError(error, 'sessionsPage.copy.failed'),
    });
  }

  function browse(tab: LibraryTab) {
    setLibraryTab(tab);
    setSideTab('library');
    setPanelOpen(true);
  }

  const sideTabs: EditorSideTabDef<SideTab>[] = [
    {
      id: 'info',
      label: t('sessionsPage.editor.panel.info'),
      icon: Info,
      content: <SessionInfoPanel draft={doc} copies={session.exerciseCopies ?? []} autoMinutes={autoMinutes} readOnly={readOnly} invalid={invalid} edit={edit} />,
    },
    ...(readOnly
      ? []
      : [
          {
            id: 'library' as const,
            label: t('sessionsPage.editor.panel.library'),
            icon: Layers,
            content: (
              <SessionLibraryPanel
                tab={libraryTab}
                onTabChange={setLibraryTab}
                addingWorkoutId={addingWorkoutId}
                onAddWorkout={(id) => void addWorkout(id)}
                onAddExercise={(ref) => addExercise(ref)}
              />
            ),
          },
        ]),
  ];

  /** The index of the block a drop landed on: the block itself, or the block holding the row it landed on. */
  function dropIndex(targetId: unknown): number {
    if (targetId === BLOCKS_LIST_ID) {
      return doc.blocks.length;
    }
    const direct = doc.blocks.findIndex((block) => block.key === targetId);
    return direct !== -1 ? direct : doc.blocks.findIndex((block) => block.exercises.some((exercise) => exercise.key === targetId));
  }

  return (
    <DragDropProvider
      sensors={DRAG_SENSORS}
      plugins={(defaults) => defaults.map((plugin) => (plugin === Feedback ? Feedback.configure({ dropAnimation: null }) : plugin))}
      onDragEnd={(event) => {
        if (event.canceled || readOnly) {
          return;
        }
        const { source, target } = event.operation;
        const targetId = target?.id;
        if (targetId === undefined) {
          return;
        }
        const at = dropIndex(targetId);
        const workout = readWorkoutDrag(source?.data);
        if (workout) {
          if (at !== -1) {
            void addWorkout(workout.workoutId, at);
          }
          return;
        }
        const library = readLibraryDrag(source?.data);
        if (library) {
          if (at !== -1) {
            addExercise({ exerciseId: library.exerciseId, name: library.name }, at);
          }
          return;
        }
        const block = readBlockDrag(source?.data);
        if (block) {
          const from = doc.blocks.findIndex((candidate) => candidate.key === block.key);
          const to = targetId === BLOCKS_LIST_ID ? doc.blocks.length - 1 : at;
          if (from !== -1 && to !== -1) {
            edit((current) => moveBlock(current, from, to));
          }
          return;
        }
        const row = readRowDrag(source?.data);
        if (row) {
          // A row only reorders inside its own block.
          const owner = doc.blocks.find((candidate) => candidate.exercises.some((exercise) => exercise.key === row.key));
          const from = owner?.exercises.findIndex((exercise) => exercise.key === row.key) ?? -1;
          const to = owner?.exercises.findIndex((exercise) => exercise.key === targetId) ?? -1;
          if (owner && from !== -1 && to !== -1) {
            edit((current) => editBlockRows(current, owner.key, (view) => moveExercise(view, from, to)));
          }
        }
      }}
    >
      <div className="flex h-full min-h-0">
        <EditorSidePanel
          tabs={sideTabs}
          tab={readOnly ? 'info' : sideTab}
          onTabChange={setSideTab}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          labels={{
            tabs: t('sessionsPage.editor.panel.tabs'),
            collapse: t('sessionsPage.editor.panel.collapse'),
            expand: t('sessionsPage.editor.panel.expand'),
            openTab: (name) => t('sessionsPage.editor.panel.open', { name }),
          }}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <SessionEditorHeader
            name={doc.name}
            blockCount={doc.blocks.length}
            minutes={shownMinutes}
            readOnly={readOnly}
            dirty={dirty}
            saving={updateMutation.isPending}
            saveDisabled={conflict}
            canUndo={state.canUndo}
            canRedo={state.canRedo}
            onBack={() => navigate('/sessions')}
            onUndo={state.undo}
            onRedo={state.redo}
            onSave={() => void save()}
          />

          <div data-testid="session-editor-scroll" className="@container flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-4">
            {readOnly && (
              <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
                <span className="min-w-0 flex-1">{t('sessionsPage.editor.readOnly.note')}</span>
                <Button type="button" variant="outline" size="sm" disabled={copyMutation.isPending} onClick={copyToMine}>
                  {t('sessionsPage.editor.readOnly.copy')}
                </Button>
              </div>
            )}
            {conflict && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                <span className="min-w-0 flex-1">{t('sessionsPage.editor.conflict.message')}</span>
                <Button type="button" variant="outline" size="sm" onClick={onReload}>
                  {t('sessionsPage.editor.conflict.reload')}
                </Button>
              </div>
            )}
            {saveError && !conflict && (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                {saveError}
              </p>
            )}
            {!readOnly && (
              <SessionAttentionBanner
                notes={session.attention ?? []}
                dismissing={dismissAttention.isPending}
                onDismiss={() =>
                  dismissAttention.mutate(templateId, {
                    onError: (error) => showApiError(error, 'sessionsPage.attention.dismissFailed'),
                  })
                }
              />
            )}
            <SessionBlocks
              draft={doc}
              readOnly={readOnly}
              invalid={invalid}
              editingKey={editingKey}
              onEditingChange={setEditingKey}
              edit={edit}
              onBrowse={browse}
            />
          </div>
        </div>
      </div>

      <WorkoutLeaveDialog blocker={blocker} />
    </DragDropProvider>
  );
}
