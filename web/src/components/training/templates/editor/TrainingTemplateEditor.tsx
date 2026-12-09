import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Feedback, KeyboardSensor, PointerSensor } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { Info, Layers } from 'lucide-react';
import type { TrainingPlanTemplateDetailDto, TrainingTemplateWeek } from '@/api/generated';
import EditorSidePanel, { type EditorSideTabDef } from '@/components/editor/EditorSidePanel';
import { dragActivationConstraints } from '@/components/forms/builder/form-builder-drag';
import { errorCodes } from '@/components/training/sessions/editor/sessionEditorErrors';
import TemplateApplyDialog from '@/components/training/templates/editor/TemplateApplyDialog';
import TemplateEditorHeader from '@/components/training/templates/editor/TemplateEditorHeader';
import TemplateInfoPanel from '@/components/training/templates/editor/TemplateInfoPanel';
import TemplateLibraryPanel, { type TemplateLibraryTab } from '@/components/training/templates/editor/TemplateLibraryPanel';
import TemplateProgramGrid from '@/components/training/templates/editor/TemplateProgramGrid';
import TemplateWeekMenu from '@/components/training/templates/editor/TemplateWeekMenu';
import TemplateSessionView from '@/components/training/templates/editor/TemplateSessionView';
import { planDrop, type DropPlan } from '@/components/training/templates/editor/template-editor-drag';
import type { SessionViewActions } from '@/components/training/templates/editor/template-session-drag';
import {
  buildUpdateRequest,
  docFromDetail,
  sessionCountOf,
  sessionFromLibrary,
  sessionFromWorkout,
  validateDoc,
  weekSessionCount,
  workoutFromLibrary,
  type CapReason,
} from '@/components/training/templates/editor/templateEditorModel';
import { sessionFromExercise } from '@/components/training/templates/editor/templateSessionAdapter';
import { useTemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { WorkoutLeaveDialog } from '@/components/training/workouts/editor/WorkoutEditorHeader';
import { Button } from '@/components/ui/button';
import { sidePanelStartsOpen } from '@/hooks/useSidePanelStartsOpen';
import {
  useLibrarySessionLoader,
  useLibraryTemplateDetailLoader,
  useLibraryWorkoutDetailLoader,
  useUpdateTrainingTemplate,
} from '@/hooks/useTrainingTemplatesQueries';
import { useUnsavedChangesBlocker } from '@/hooks/useUnsavedChangesBlocker';
import { showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

export const VERSION_CONFLICT_CODE = 'TRAINING_PLAN_TEMPLATE_VERSION_CONFLICT';

type SideTab = 'info' | 'library';

function serverInfoFrom(detail: TrainingPlanTemplateDetailDto) {
  return { usedByClientCount: detail.usedByClientCount ?? 0, bodyParts: detail.exerciseBodyParts, visibility: detail.visibility };
}

const DRAG_SENSORS = [PointerSensor.configure({ activationConstraints: dragActivationConstraints }), KeyboardSensor];

interface Props {
  template: TrainingPlanTemplateDetailDto;
  /** Refetches the server copy and remounts the editor on it, dropping the local edits. */
  onReload: () => void;
}

/** The editor for one loaded training template. Mounted once per load, so the document is local until it is saved. */
export default function TrainingTemplateEditor({ template, onReload }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const templateId = template.templateId ?? '';
  const readOnly = template.isOwnedByCurrentUser === false;

  const [initial] = useState(() => docFromDetail(template));
  const [version, setVersion] = useState(template.version ?? 0);
  const [conflict, setConflict] = useState(false);
  // Server facts shown on the Template info tab; outside the undo document, refreshed from each save response.
  const [serverInfo, setServerInfo] = useState(() => serverInfoFrom(template));
  const [panelOpen, setPanelOpen] = useState(sidePanelStartsOpen);
  const [sideTab, setSideTab] = useState<SideTab>('library');
  const [libraryTab, setLibraryTab] = useState<TemplateLibraryTab>('sessions');
  const [addingId, setAddingId] = useState<string | null>(null);
  // A library template that waits for the Append / Override choice.
  const [pendingApply, setPendingApply] = useState<{ name: string; weeks: TrainingTemplateWeek[] } | null>(null);
  // Filled by the Session view while it has a session open: library "+" and drops go to it.
  const sessionActions = useRef<SessionViewActions | null>(null);

  const state = useTemplateEditorState(initial, {
    onRefused: (reason: CapReason) => useToastStore.getState().addToast(t(`trainingTemplates.editor.refused.${reason}`), 'error'),
  });
  const { doc } = state;
  const dirty = !readOnly && state.dirty;

  const updateMutation = useUpdateTrainingTemplate();
  const loadSession = useLibrarySessionLoader();
  const loadWorkout = useLibraryWorkoutDetailLoader();
  const loadTemplate = useLibraryTemplateDetailLoader();
  const { blocker } = useUnsavedChangesBlocker(dirty);

  // Alt is read at drop time: a drag that starts plain and presses Alt before the drop still copies.
  const altRef = useRef(false);
  useEffect(() => {
    function track(event: KeyboardEvent | PointerEvent) {
      altRef.current = event.altKey;
    }
    window.addEventListener('keydown', track);
    window.addEventListener('keyup', track);
    window.addEventListener('pointermove', track);
    return () => {
      window.removeEventListener('keydown', track);
      window.removeEventListener('keyup', track);
      window.removeEventListener('pointermove', track);
    };
  }, []);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function runPlan(plan: DropPlan) {
    try {
      switch (plan.kind) {
        case 'moveSession':
          state.moveSession(plan.sessionId, plan.weekNumber, plan.dayOfWeek);
          return;
        case 'copySession':
          state.copySession(plan.sessionId, plan.weekNumber, plan.dayOfWeek);
          return;
        case 'addLibrarySession': {
          setAddingId(plan.templateId);
          const detail = await loadSession(plan.templateId);
          state.addSession(plan.weekNumber, plan.dayOfWeek, sessionFromLibrary(detail));
          return;
        }
        case 'newSessionFromWorkout': {
          setAddingId(plan.workoutId);
          const workout = await loadWorkout(plan.workoutId);
          state.addSession(plan.weekNumber, plan.dayOfWeek, sessionFromWorkout(workout));
          return;
        }
        case 'newSessionFromExercise':
          state.addSession(plan.weekNumber, plan.dayOfWeek, sessionFromExercise({ exerciseId: plan.exerciseId, name: plan.name }));
          return;
        case 'appendWorkout': {
          setAddingId(plan.workoutId);
          const workout = await loadWorkout(plan.workoutId);
          state.addWorkoutToSession(plan.sessionId, workoutFromLibrary(workout));
          return;
        }
        case 'applyTemplate': {
          setAddingId(plan.templateId);
          const detail = await loadTemplate(plan.templateId);
          state.applyTemplateWeeks(plan.weekNumber, docFromDetail(detail).weeks);
          return;
        }
        case 'reorderWeek':
          state.moveWeek(plan.fromWeekNumber, plan.toWeekNumber);
          return;
        case 'none':
          return;
      }
    } catch (error) {
      showApiError(error, 'trainingTemplates.editor.errors.addFailed');
    } finally {
      setAddingId(null);
    }
  }

  /** Library "+" on a session or workout: a new session on the selected day; in the Session view it feeds the open session. */
  function addToSelectedDay(kind: 'session' | 'workout', id: string) {
    if (state.view === 'session' && sessionActions.current) {
      if (kind === 'workout') {
        sessionActions.current.addWorkout(id);
        return;
      }
      if (sessionActions.current.addLibrarySession(id)) {
        return;
      }
    }
    const target = state.selectedDay;
    if (!target) {
      return;
    }
    const base = { weekNumber: target.weekNumber, dayOfWeek: target.dayOfWeek };
    void runPlan(kind === 'session' ? { kind: 'addLibrarySession', templateId: id, ...base } : { kind: 'newSessionFromWorkout', workoutId: id, ...base });
  }

  /** Library "+" on an exercise: a new session on the selected day; in the Session view it becomes a block. */
  function addExerciseToDay(ref: { exerciseId: string; name: string }) {
    if (state.view === 'session' && sessionActions.current) {
      sessionActions.current.addExercise(ref);
      return;
    }
    const target = state.selectedDay;
    if (target) {
      void runPlan({ kind: 'newSessionFromExercise', exerciseId: ref.exerciseId, name: ref.name, ...target });
    }
  }

  /** Library "+" on a template: applies it straight away on an empty template, else asks Append or Override. */
  async function addTemplate(id: string, name: string) {
    setAddingId(id);
    try {
      const detail = await loadTemplate(id);
      const weeks = docFromDetail(detail).weeks;
      if (sessionCountOf(state.getDoc().weeks) === 0) {
        state.applyTemplateByDay(weeks, 'append');
      } else {
        setPendingApply({ name: detail.name ?? name, weeks });
      }
    } catch (error) {
      showApiError(error, 'trainingTemplates.editor.errors.addFailed');
    } finally {
      setAddingId(null);
    }
  }

  function confirmApply(mode: 'append' | 'override') {
    if (pendingApply) {
      state.applyTemplateByDay(pendingApply.weeks, mode);
    }
    setPendingApply(null);
  }

  async function save() {
    const issues = validateDoc(doc);
    if (issues.length > 0) {
      const first = issues[0];
      useToastStore.getState().addToast(t(first?.messageKey ?? 'trainingTemplates.editor.errors.saveFailed', first?.params), 'error');
      return;
    }
    const sent = doc;
    try {
      const saved = await updateMutation.mutateAsync({ templateId, request: buildUpdateRequest(sent, version) });
      setVersion(saved.version ?? version + 1);
      setServerInfo(serverInfoFrom(saved));
      state.markSaved(docFromDetail(saved), sent);
      setConflict(false);
    } catch (error) {
      if (errorCodes(error).includes(VERSION_CONFLICT_CODE)) {
        setConflict(true);
        useToastStore.getState().addToast(t(`apiErrors.${VERSION_CONFLICT_CODE}`), 'error');
        return;
      }
      showApiError(error, 'trainingTemplates.editor.errors.saveFailed');
    }
  }

  const sideTabs: EditorSideTabDef<SideTab>[] = [
    {
      id: 'info',
      label: t('trainingTemplates.editor.panel.info'),
      icon: Info,
      content: (
        <TemplateInfoPanel
          doc={doc}
          edit={state.edit}
          readOnly={readOnly}
          selectedSessionId={state.selectedSessionId}
          usedByClientCount={serverInfo.usedByClientCount}
          bodyParts={serverInfo.bodyParts}
          visibility={serverInfo.visibility}
        />
      ),
    },
    ...(readOnly
      ? []
      : [
          {
            id: 'library' as const,
            label: t('trainingTemplates.editor.panel.library'),
            icon: Layers,
            content: (
              <TemplateLibraryPanel
                tab={libraryTab}
                onTabChange={setLibraryTab}
                templateId={templateId}
                addingId={addingId}
                addDisabledHint={state.view === 'program' && !state.selectedDay ? t('trainingTemplates.editor.library.selectDayHint') : undefined}
                onAddSession={(id) => addToSelectedDay('session', id)}
                onAddWorkout={(id) => addToSelectedDay('workout', id)}
                onAddTemplate={(id, name) => void addTemplate(id, name)}
                onAddExercise={addExerciseToDay}
              />
            ),
          },
        ]),
  ];

  function browse(tab: 'workouts' | 'exercises') {
    setLibraryTab(tab);
    setSideTab('library');
    setPanelOpen(true);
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
        if (state.view === 'session') {
          sessionActions.current?.drop(source?.data, target?.id);
          return;
        }
        const native = event.nativeEvent;
        const alt = native instanceof MouseEvent || native instanceof KeyboardEvent ? native.altKey : altRef.current;
        void runPlan(planDrop(state.doc, source?.data, target?.id, alt || altRef.current));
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
            tabs: t('trainingTemplates.editor.panel.tabs'),
            collapse: t('trainingTemplates.editor.panel.collapse'),
            expand: t('trainingTemplates.editor.panel.expand'),
            openTab: (name) => t('trainingTemplates.editor.panel.open', { name }),
          }}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TemplateEditorHeader
            name={doc.name}
            view={state.view}
            onViewChange={state.setView}
            readOnly={readOnly}
            dirty={dirty}
            saving={updateMutation.isPending}
            saveDisabled={conflict}
            canUndo={state.canUndo}
            canRedo={state.canRedo}
            onBack={() => navigate('/training-templates')}
            onUndo={state.undo}
            onRedo={state.redo}
            onSave={() => void save()}
          />

          <div data-testid="template-editor-scroll" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-6 py-4">
            {readOnly && (
              <p role="note" className="rounded-xl border border-line bg-muted px-3.5 py-2.5 text-body text-foreground">
                {t('trainingTemplates.editor.readOnly')}
              </p>
            )}
            {conflict && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-body text-destructive">
                <span className="min-w-0 flex-1">{t('trainingTemplates.editor.conflict.message')}</span>
                <Button type="button" variant="outline" size="sm" onClick={onReload}>
                  {t('trainingTemplates.editor.conflict.reload')}
                </Button>
              </div>
            )}
            {state.view === 'program' ? (
              <TemplateProgramGrid
                weeks={state.weeks}
                trainingDays={doc.trainingDays}
                readOnly={readOnly}
                selectedSessionId={state.selectedSessionId}
                selectedDay={readOnly ? null : state.selectedDay}
                onOpenSession={state.openSession}
                onAddSession={state.startCustomSession}
                onSelectDay={state.toggleDay}
                onAddWeek={() => void state.addWeek()}
                onCopyLastWeek={() => void state.copyLastWeek(false)}
                onCopyWeekWithProgression={() => void state.copyLastWeek(true)}
                renderWeekMenu={(week) =>
                  readOnly ? null : (
                    <TemplateWeekMenu
                      weekNumber={week.weekNumber ?? 0}
                      sessionCount={weekSessionCount(week)}
                      onlyWeek={state.weeks.length <= 1}
                      onDuplicate={() => void state.duplicateWeek(week.weekNumber ?? 0)}
                      onInsertAbove={() => void state.insertWeek((week.weekNumber ?? 1) - 1)}
                      onInsertBelow={() => void state.insertWeek(week.weekNumber ?? 0)}
                      onClear={() => void state.clearWeek(week.weekNumber ?? 0)}
                      onDelete={() => void state.deleteWeek(week.weekNumber ?? 0)}
                    />
                  )
                }
              />
            ) : (
              <TemplateSessionView state={state} readOnly={readOnly} actionsRef={sessionActions} onBrowse={browse} />
            )}
          </div>
        </div>
      </div>

      <TemplateApplyDialog
        open={pendingApply !== null}
        templateName={pendingApply?.name ?? ''}
        onCancel={() => setPendingApply(null)}
        onAppend={() => confirmApply('append')}
        onOverride={() => confirmApply('override')}
      />
      <WorkoutLeaveDialog blocker={blocker} />
    </DragDropProvider>
  );
}
