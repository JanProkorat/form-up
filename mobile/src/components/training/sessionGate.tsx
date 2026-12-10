import type { ReactElement } from 'react';
import type { TFunction } from 'i18next';

import { getErrorStatus } from '@/api/errors';
import { isOfflineEmpty, showsError } from '@/lib/queryState';

import { TrainingState } from './TrainingState';
import type { useSessionTarget } from './useSessionTarget';

type Target = ReturnType<typeof useSessionTarget>;

/** The loading, offline, error or not-found screen for a session route, or null once the session is ready. */
export function sessionGate(target: Target, t: TFunction, onBack: () => void): ReactElement | null {
  if (target.pending) return <TrainingState kind="pending" onBack={onBack} />;
  if (isOfflineEmpty(target.failed)) return <TrainingState kind="offline" onBack={onBack} />;
  if (showsError(target.failed) && getErrorStatus(target.failed.error) !== 404) {
    return (
      <TrainingState
        kind="error"
        title={t('training.error.title')}
        body={t('training.error.body')}
        onBack={onBack}
        onRetry={() => void target.failed.refetch()}
      />
    );
  }
  if (!target.session) {
    return <TrainingState kind="empty" title={t('training.notFound.title')} body={t('training.notFound.body')} onBack={onBack} />;
  }
  return null;
}
