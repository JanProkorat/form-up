import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import TrainingTemplateEditor from '@/components/training/templates/editor/TrainingTemplateEditor';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAutoCollapseSidebar } from '@/hooks/useAutoCollapseSidebar';
import { useTrainingTemplate } from '@/hooks/useTrainingTemplatesQueries';
import { getErrorCode, getErrorStatus } from '@/lib/api-errors';

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/training-templates"
      className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-ink outline-none hover:underline focus-visible:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('trainingTemplates.editor.back')}
    </Link>
  );
}

/** The training template editor page: loads one template and hosts the editor on it. */
export default function TrainingTemplateEditorPage() {
  const { t } = useTranslation();
  const { templateId } = useParams();
  useAutoCollapseSidebar();
  const templateQuery = useTrainingTemplate(templateId);
  const [reloadCount, setReloadCount] = useState(0);

  if (templateQuery.isPending) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-full w-full rounded-2xl" />
      </div>
    );
  }

  // A failed background refetch keeps the cached data: keep the editor mounted so unsaved edits survive.
  if (templateQuery.isError && templateQuery.data === undefined) {
    const notFound =
      getErrorStatus(templateQuery.error) === 404 || getErrorCode(templateQuery.error) === 'TRAINING_PLAN_TEMPLATE_NOT_FOUND';
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <BackLink />
        {notFound ? (
          <div className="flex flex-col items-start gap-1">
            <p className="text-copy font-bold text-ink">{t('trainingTemplates.editor.notFound.title')}</p>
            <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.notFound.body')}</p>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-destructive">{t('trainingTemplates.editor.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void templateQuery.refetch()}>
              {t('trainingTemplates.retry')}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <TrainingTemplateEditor
      key={`${templateId}:${reloadCount}`}
      template={templateQuery.data}
      onReload={() => {
        void templateQuery.refetch().then(() => setReloadCount((count) => count + 1));
      }}
    />
  );
}
