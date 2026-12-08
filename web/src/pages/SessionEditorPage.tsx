import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SessionEditor from '@/components/training/sessions/editor/SessionEditor';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/useSessionsQueries';
import { getErrorCode, getErrorStatus } from '@/lib/api-errors';

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/sessions"
      className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-ink outline-none hover:underline focus-visible:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('sessionsPage.editor.back')}
    </Link>
  );
}

/** The session editor page: loads one session and hosts the editor on it. */
export default function SessionEditorPage() {
  const { t } = useTranslation();
  const { templateId } = useParams();
  const sessionQuery = useSession(templateId);
  const [reloadCount, setReloadCount] = useState(0);

  if (sessionQuery.isPending) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-full w-full rounded-2xl" />
      </div>
    );
  }

  // A failed background refetch keeps the cached data: keep the editor mounted so unsaved edits survive.
  if (sessionQuery.isError && sessionQuery.data === undefined) {
    const notFound = getErrorStatus(sessionQuery.error) === 404 || getErrorCode(sessionQuery.error) === 'SESSION_TEMPLATE_NOT_FOUND';
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <BackLink />
        {notFound ? (
          <div className="flex flex-col items-start gap-1">
            <p className="text-copy font-bold text-ink">{t('sessionsPage.editor.notFound.title')}</p>
            <p className="text-body text-muted-foreground">{t('sessionsPage.editor.notFound.body')}</p>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-destructive">{t('sessionsPage.editor.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void sessionQuery.refetch()}>
              {t('sessionsPage.retry')}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <SessionEditor
      key={`${templateId}:${reloadCount}`}
      session={sessionQuery.data}
      onReload={() => {
        void sessionQuery.refetch().then(() => setReloadCount((count) => count + 1));
      }}
    />
  );
}
