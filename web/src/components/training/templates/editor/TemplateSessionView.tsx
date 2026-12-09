import { useTranslation } from 'react-i18next';
import type { TrainingSession } from '@/api/generated';
import type { SessionDraftTarget } from '@/components/training/templates/editor/templateEditorModel';

interface Props {
  /** The session of the week tree the view shows, if any. */
  session: TrainingSession | undefined;
  /** A custom session that is not in the week tree yet (board 57-07). */
  draft: SessionDraftTarget | null;
}

/** The Session view. Its content is #2563's; this placeholder names what the view was opened on. */
export default function TemplateSessionView({ session, draft }: Props) {
  const { t } = useTranslation();
  return (
    <div data-testid="template-session-view" className="flex flex-col gap-1 p-6">
      <p className="text-copy font-bold text-ink">
        {draft
          ? t('trainingTemplates.editor.sessionView.custom', { week: draft.weekNumber, day: t(`trainingTemplates.editor.days.${draft.dayOfWeek}`) })
          : session
            ? session.name
            : t('trainingTemplates.editor.sessionView.none')}
      </p>
      <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.sessionView.placeholder')}</p>
    </div>
  );
}
