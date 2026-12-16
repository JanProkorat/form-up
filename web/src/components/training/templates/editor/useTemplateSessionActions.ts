import { useTranslation } from 'react-i18next';
import type { TrainingSession } from '@/api/generated';
import { removeSession } from '@/components/training/templates/editor/templateEditorModel';
import { buildCreateSessionRequest, copySessionToWeeks, linkSessionSource } from '@/components/training/templates/editor/templateSessionAdapter';
import type { TemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { useCreateSession } from '@/hooks/useSessionsQueries';
import { showApiError } from '@/lib/api-errors';
import { useToastStore } from '@/stores/toast';

/** The session-level actions of the popover and the Day view panel: copy to weeks, save to my sessions, remove. */
export function useTemplateSessionActions(state: Pick<TemplateEditorState, 'doc' | 'edit'>, session: TrainingSession) {
  const { t } = useTranslation();
  const createSession = useCreateSession();
  const sessionId = session.sessionId ?? '';
  const sessionName = session.name ?? '';

  function copyToWeeks(weekNumbers: readonly number[]) {
    const result = copySessionToWeeks(state.doc, sessionId, weekNumbers);
    if (result.copied.length > 0) {
      state.edit(() => result.doc);
      useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.copy.done', { count: result.copied.length }), 'success');
    }
    for (const refused of result.refused) {
      useToastStore
        .getState()
        .addToast(`${t('trainingTemplates.editor.program.week', { number: refused.weekNumber })}: ${t(`trainingTemplates.editor.refused.${refused.reason}`)}`, 'error');
    }
  }

  function saveToMine() {
    createSession.mutate(buildCreateSessionRequest(session), {
      onSuccess: (created) => {
        if (created.templateId) {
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
