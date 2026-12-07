import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/** Placeholder for the session editor route; the editor replaces it. */
export default function SessionEditorPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/sessions"
        className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-ink outline-none hover:underline focus-visible:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('sessionsPage.editor.back')}
      </Link>
      <h1 className="text-display font-semibold text-ink">{t('sessionsPage.editor.title')}</h1>
    </div>
  );
}
