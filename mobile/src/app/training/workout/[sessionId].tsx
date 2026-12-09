import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';

import { LiveWorkout } from '@/components/training/LiveWorkout';
import { TrainingState } from '@/components/training/TrainingState';
import { buildSteps } from '@/components/training/live';
import { sessionGate } from '@/components/training/sessionGate';
import { useSessionTarget } from '@/components/training/useSessionTarget';

/** The live workout of a session whose log was started on the session screen (`logId` in the route). */
export default function WorkoutScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const target = useSessionTarget();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  const gate = sessionGate(target, t, goBack);
  if (gate) return gate;
  if (!target.session || !target.planId || !target.logId) {
    return <TrainingState kind="empty" title={t('training.notFound.title')} body={t('training.notFound.body')} onBack={goBack} />;
  }
  if (buildSteps(target.session).length === 0) {
    return <TrainingState kind="empty" title={t('training.live.emptyTitle')} body={t('training.live.emptyBody')} onBack={goBack} />;
  }
  return <LiveWorkout session={target.session} planId={target.planId} logId={target.logId} />;
}
