import { useTranslation } from 'react-i18next';
import type { TrainingSession } from '@/api/generated';
import { refusedKey, usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { locateSession, removeSession, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { buildCreateSessionRequest, copySessionToWeeks, linkSessionSource } from '@/components/training/templates/editor/templateSessionAdapter';
import type { PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import { useCreateSession } from '@/hooks/useSessionsQueries';
import { showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

/** The session-level actions of the popover and the Day view panel: copy to weeks, save to my sessions, remove. */
export function useTemplateSessionActions<D extends WeeksDoc>(state: Pick<PlanEditorState<D>, 'doc' | 'edit'>, session: TrainingSession) {
  const { t } = useTranslation();
  const { planFields, texts, locks } = usePlanEditorHost();
  const createSession = useCreateSession();
  const sessionId = session.sessionId ?? '';
  const sessionName = session.name ?? '';

  function copyToWeeks(weekNumbers: readonly number[]) {
    // A day can pass while the weeks are being picked.
    const dayOfWeek = locateSession(state.doc, sessionId)?.dayOfWeek ?? 0;
    const past = weekNumbers.filter((number) => locks.day?.(number, dayOfWeek));
    const open = weekNumbers.filter((number) => !past.includes(number));
    const result = copySessionToWeeks(state.doc, sessionId, open, planFields);
    if (past.length > 0) {
      const weeks = past.map((number) => t('trainingTemplates.editor.program.week', { number })).join(', ');
      useToastStore.getState().addToast(t(open.length > 0 ? 'clientTrainingEditor.locks.weeksSkipped' : 'clientTrainingEditor.locks.allWeeksSkipped', { weeks }), 'error');
    }
    if (result.copied.length > 0 && state.edit(() => result.doc)) {
      useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.copy.done', { count: result.copied.length }), 'success');
    }
    for (const refused of result.refused) {
      useToastStore
        .getState()
        .addToast(`${t('trainingTemplates.editor.program.week', { number: refused.weekNumber })}: ${t(refusedKey(refused.reason, texts))}`, 'error');
    }
  }

  function saveToMine() {
    createSession.mutate(buildCreateSessionRequest(session), {
      onSuccess: (created) => {
        // A session locked in the meantime keeps its content as it was.
        if (created.templateId && !locks.session?.(sessionId)) {
          const templateId = created.templateId;
          state.edit((current) => linkSessionSource(current, sessionId, templateId));
        }
        useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.saveToMine.done', { name: sessionName }), 'success');
      },
      onError: (error) => showApiError(error, 'trainingTemplates.editor.sessionView.saveToMine.failed'),
    });
  }

  function remove() {
    state.edit((current) => removeSession(current, sessionId));
  }

  return { copyToWeeks, saveToMine, remove, saving: createSession.isPending };
}
