import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Feedback, KeyboardSensor, PointerSensor } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { Dumbbell, Info } from 'lucide-react';
import type { PublicSessionResolution, WorkoutTemplateResponse } from '@/api/generated';
import type { PublicSessionRef } from '@/components/training/exercises/ExerciseDrawerModel';
import { sidePanelStartsOpen } from '@/hooks/useSidePanelStartsOpen';
import EditorSidePanel,{ type EditorSideTabDef } from '@/components/editor/EditorSidePanel';
import { dragActivationConstraints } from '@/components/forms/builder/form-builder-drag';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import WorkoutAttentionBanner from '@/components/training/workouts/editor/WorkoutAttentionBanner';
import WorkoutEditorHeader, { WorkoutLeaveDialog } from '@/components/training/workouts/editor/WorkoutEditorHeader';
import WorkoutInfoPanel, { type TagsControl } from '@/components/training/workouts/editor/WorkoutInfoPanel';
import WorkoutMain from '@/components/training/workouts/editor/WorkoutMain';
import WorkoutSessionsDialog from '@/components/training/workouts/WorkoutSessionsDialog';
import { publicSessionsOf } from '@/components/training/workouts/workoutSessionsErrors';
import { LIST_ID, readLibraryDrag, readRowDrag } from '@/components/training/workouts/editor/workout-editor-drag';
import {
  addExercise,
  buildConfig,
  buildUpdateRequest,
  copyIdsOf,
  draftFromResponse,
  draftSignature,
  moveExercise,
  validateDraft,
  type CopyControl,
  type ExerciseRef,
  type WorkoutDraft,
} from '@/components/training/workouts/editor/workoutEditorModel';
import { Button } from '@/components/ui/button';
import { useTrainingTags, useCreateTrainingTag } from '@/hooks/useTrainingTagsQueries';
import { useUnsavedChangesBlocker } from '@/hooks/useUnsavedChangesBlocker';
import { useSaveWorkoutExerciseCopy } from '@/hooks/useExercisesQueries';
import { useDismissWorkoutAttention, useReplaceWorkoutTags, useUpdateWorkout } from '@/hooks/useWorkoutsQueries';
import { getErrorCode, getErrorStatus, getProblemBody, showApiError, showSuccess } from '@/lib/api-errors';

type SideTab = 'info' | 'library';

const MAX_TAGS = 20;
const DRAG_SENSORS = [PointerSensor.configure({ activationConstraints: dragActivationConstraints }), KeyboardSensor];
const CONFLICT_CODE = 'WORKOUT_TEMPLATE_VERSION_CONFLICT';
const PRIVATE_EXERCISES_CODE = 'WORKOUT_TEMPLATE_HAS_PRIVATE_EXERCISES';

/** The names of the private exercises a refused public save lists; the field is not in the generated client. */
function privateExerciseNames(error: unknown): string[] {
  const list = getProblemBody(error)?.privateExercises;
  if (!Array.isArray(list)) {
    return [];
  }
  const names: string[] = [];
  for (const entry of list as unknown[]) {
    if (typeof entry === 'object' && entry !== null) {
      const { name } = entry as { name?: unknown };
      if (typeof name === 'string' && name !== '') {
        names.push(name);
      }
    }
  }
  return names;
}

/** Every code a failed request names: the top-level `errorCode`, then each error's `code` and `reason`. */
function errorCodes(error: unknown): string[] {
  const codes = [getErrorCode(error)];
  const errors = getProblemBody(error)?.errors;
  if (Array.isArray(errors)) {
    for (const entry of errors as unknown[]) {
      if (typeof entry === 'object' && entry !== null) {
        const { code, reason } = entry as { code?: unknown; reason?: unknown };
        codes.push(typeof code === 'string' ? code : null, typeof reason === 'string' ? reason : null);
      }
    }
  }
  return codes.filter((code): code is string => code !== null);
}

interface Props {
  workout: WorkoutTemplateResponse;
  /** Refetches the server copy and remounts the editor on it, dropping the local edits. */
  onReload: () => void;
}

/** The editor for one loaded workout. Mounted once per load, so the draft is local until it is saved. */
export default function WorkoutEditor({ workout, onReload }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const templateId = workout.templateId ?? '';
  const readOnly = workout.isOwn === false;

  const [draft, setDraft] = useState<WorkoutDraft>(() => draftFromResponse(workout));
  const [savedSignature, setSavedSignature] = useState(() => draftSignature(draftFromResponse(workout)));
  const [version, setVersion] = useState(workout.version ?? 0);
  const [showErrors, setShowErrors] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(sidePanelStartsOpen);
  // The own Public sessions that block a private switch; set means the choice prompt is open.
  const [sessionsPrompt, setSessionsPrompt] = useState<PublicSessionRef[] | null>(null);
  const [resolving, setResolving] = useState<PublicSessionResolution | null>(null);
  const [sideTab, setSideTab] = useState<SideTab>(() => (!readOnly && (workout.defaultExercises?.length ?? 0) === 0 ? 'library' : 'info'));

  const updateMutation = useUpdateWorkout();
  const dirty = !readOnly && draftSignature(draft) !== savedSignature;
  const issues = useMemo(() => validateDraft(draft), [draft]);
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

  const edit = useCallback((update: (current: WorkoutDraft) => WorkoutDraft) => setDraft(update), []);

  const add = useCallback(
    (ref: ExerciseRef, at?: number) => setDraft((current) => addExercise(current, ref, at)),
    [],
  );

  /** Saves the draft; `resolution` answers the sessions prompt, so a resend never asks again. */
  async function save(resolution?: PublicSessionResolution) {
    if (issues.length > 0) {
      setShowErrors(true);
      setSaveError(t(issues[0]?.messageKey ?? 'workoutsPage.editor.errors.saveFailed'));
      return;
    }
    const sent = draft;
    setSaveError(null);
    setShowErrors(false);
    try {
      const saved = await updateMutation.mutateAsync({
        templateId,
        request: { ...buildUpdateRequest(sent, version), publicSessionResolution: resolution },
      });
      setVersion(saved.version ?? version + 1);
      setSavedSignature(draftSignature(sent));
      setConflict(false);
    } catch (error) {
      const codes = errorCodes(error);
      if (codes.includes(CONFLICT_CODE)) {
        setConflict(true);
        return;
      }
      const sessions = resolution === undefined ? publicSessionsOf(error) : null;
      if (sessions) {
        setSessionsPrompt(sessions);
        return;
      }
      if (codes.includes(PRIVATE_EXERCISES_CODE)) {
        const names = privateExerciseNames(error);
        setSaveError(
          names.length > 0
            ? t('workoutsPage.editor.errors.privateExercises', { names: names.join(', ') })
            : t(`apiErrors.${PRIVATE_EXERCISES_CODE}`),
        );
        return;
      }
      const known = codes.find((code) => t(`apiErrors.${code}`, { defaultValue: '' }) !== '');
      setSaveError(known ? t(`apiErrors.${known}`) : t('workoutsPage.editor.errors.saveFailed'));
    }
  }

  /** Sends the same save again, now with the coach's choice for their Public sessions. */
  async function resolveSessions(resolution: PublicSessionResolution) {
    setResolving(resolution);
    try {
      await save(resolution);
    } finally {
      setResolving(null);
      setSessionsPrompt(null);
    }
  }

  // --- Exercise copies: "Save as my exercise" relinks rows and bumps the version, so it needs a clean draft. ---
  const dismissAttention = useDismissWorkoutAttention();
  const saveCopy = useSaveWorkoutExerciseCopy();
  const [savingCopyId, setSavingCopyId] = useState<string | null>(null);
  const copyIds = useMemo(() => copyIdsOf(workout), [workout]);

  function saveCopyAsMine(copyId: string) {
    setSavingCopyId(copyId);
    saveCopy.mutate(copyId, {
      onSuccess: (saved) => {
        showSuccess('workoutsPage.editor.copy.saved', { name: saved.exercise?.name ?? '' });
        onReload();
      },
      onError: (error) => {
        showApiError(error, 'workoutsPage.editor.copy.saveFailed');
        // A copy that is gone (saved already, or the race was lost) stays on screen until the editor reloads.
        if (getErrorStatus(error) === 404) {
          onReload();
        }
      },
      onSettled: () => setSavingCopyId(null),
    });
  }

  const copies: CopyControl = { copyIds, saveBlocked: dirty, savingCopyId, onSave: saveCopyAsMine };

  // --- Tags: their own endpoint, saved on each change, and allowed on another trainer's workout. ---
  const allTags = useTrainingTags();
  const createTag = useCreateTrainingTag();
  const replaceTags = useReplaceWorkoutTags();
  // The API sends JSON null for an unset list despite the generated type.
  const selectedTagIds = (workout.tags ?? []).map((tag) => tag.id ?? '').filter(Boolean);

  function changeTags(ids: string[]) {
    if (ids.length > MAX_TAGS) {
      return;
    }
    replaceTags.mutate({ templateId, tagIds: ids }, { onError: (error) => showApiError(error, 'workoutsPage.editor.tags.saveFailed') });
  }

  const tags: TagsControl = {
    options: allTags.data ?? [],
    selectedIds: selectedTagIds,
    isCreating: createTag.isPending,
    onChange: changeTags,
    onCreate: async (name) => {
      try {
        const tag = await createTag.mutateAsync(name);
        if (tag.id) {
          changeTags([...selectedTagIds, tag.id]);
        }
      } catch (error) {
        if (getErrorCode(error) === 'TRAINING_TAG_NAME_ALREADY_EXISTS') {
          const existing = (allTags.data ?? []).find((tag) => tag.name?.trim().toLowerCase() === name.toLowerCase());
          if (existing?.id && !selectedTagIds.includes(existing.id)) {
            changeTags([...selectedTagIds, existing.id]);
          }
        }
        showApiError(error, 'workoutsPage.editor.tags.createFailed');
      }
    },
  };

  const sideTabs: EditorSideTabDef<SideTab>[] = [
    {
      id: 'info',
      label: t('workoutsPage.editor.panel.info'),
      icon: Info,
      content: <WorkoutInfoPanel draft={draft} readOnly={readOnly} invalid={invalid} edit={edit} tags={tags} />,
    },
    ...(readOnly
      ? []
      : [
          {
            id: 'library' as const,
            label: t('workoutsPage.editor.panel.exercises'),
            icon: Dumbbell,
            content: <ExerciseLibraryPanel readOnly={readOnly} onAdd={(ref) => add(ref)} />,
          },
        ]),
  ];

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
        const total = draft.exercises.length;
        const library = readLibraryDrag(source?.data);
        if (library) {
          const at = targetId === LIST_ID ? total : draft.exercises.findIndex((exercise) => exercise.key === targetId);
          if (targetId !== undefined && at !== -1) {
            add({ exerciseId: library.exerciseId, name: library.name }, at);
          }
          return;
        }
        const row = readRowDrag(source?.data);
        if (row) {
          const from = draft.exercises.findIndex((exercise) => exercise.key === row.key);
          const to = targetId === LIST_ID ? total - 1 : draft.exercises.findIndex((exercise) => exercise.key === targetId);
          if (from !== -1 && to !== -1) {
            setDraft((current) => moveExercise(current, from, to));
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
            tabs: t('workoutsPage.editor.panel.tabs'),
            collapse: t('workoutsPage.editor.panel.collapse'),
            expand: t('workoutsPage.editor.panel.expand'),
            openTab: (name) => t('workoutsPage.editor.panel.open', { name }),
          }}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <WorkoutEditorHeader
            name={draft.name}
            format={draft.format}
            formatConfig={buildConfig(draft.format, draft.fields)}
            readOnly={readOnly}
            dirty={dirty}
            saving={updateMutation.isPending}
            saveDisabled={conflict}
            onBack={() => navigate('/workouts')}
            onSave={() => void save()}
          />

          <div data-testid="workout-editor-scroll" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-4">
            {readOnly && (
              <p role="note" className="rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
                {t('workoutsPage.editor.readOnly')}
              </p>
            )}
            {conflict && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                <span className="min-w-0 flex-1">{t('workoutsPage.editor.conflict.message')}</span>
                <Button type="button" variant="outline" size="sm" onClick={onReload}>
                  {t('workoutsPage.editor.conflict.reload')}
                </Button>
              </div>
            )}
            {saveError && !conflict && (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                {saveError}
              </p>
            )}
            {!readOnly && (
              <WorkoutAttentionBanner
                notes={workout.attention ?? []}
                dismissing={dismissAttention.isPending}
                onDismiss={() =>
                  dismissAttention.mutate(templateId, {
                    onError: (error) => showApiError(error, 'workoutsPage.attention.dismissFailed'),
                  })
                }
              />
            )}
            <WorkoutMain draft={draft} readOnly={readOnly} invalid={invalid} edit={edit} copies={readOnly ? undefined : copies} />
          </div>
        </div>
      </div>

      <WorkoutSessionsDialog
        open={sessionsPrompt !== null}
        mode="madePrivate"
        workoutName={draft.name.trim() || (workout.name ?? '')}
        sessions={sessionsPrompt ?? []}
        resolving={resolving}
        onResolve={(resolution) => void resolveSessions(resolution)}
        onCancel={() => setSessionsPrompt(null)}
      />

      <WorkoutLeaveDialog blocker={blocker} />
    </DragDropProvider>
  );
}
