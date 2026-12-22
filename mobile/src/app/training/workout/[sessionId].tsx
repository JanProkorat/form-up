import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';

import { LiveWorkout } from '@/components/training/LiveWorkout';
import { TrainingState } from '@/components/training/TrainingState';
import { buildSteps } from '@/components/training/live';
import type { PlannedSession } from '@/components/training/model';
import { sessionGate } from '@/components/training/sessionGate';
import { useSessionTarget } from '@/components/training/useSessionTarget';

type HeldWorkout = { session: PlannedSession; planId: string; logId: string };

/** The live workout of a session whose log was started on the session screen (`logId` in the route). */
export default function WorkoutScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const target = useSessionTarget();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/training'));
  // Held for the whole workout: a plan refetch after a coach edit must not swap or unmount it mid-way.
  const [held, setHeld] = useState<HeldWorkout | null>(null);

  if (held && held.logId === target.logId) {
    return <LiveWorkout session={held.session} planId={held.planId} logId={held.logId} />;
  }
  const gate = sessionGate(target, t, goBack);
  if (gate) return gate;
  if (!target.session || !target.planId || !target.logId) {
    return <TrainingState kind="empty" title={t('training.notFound.title')} body={t('training.notFound.body')} onBack={goBack} />;
  }
  // The cached plan can be stale, so wait for the running refetch before holding a session.
  if (target.plan.isFetching) return <TrainingState kind="pending" onBack={goBack} />;
  if (buildSteps(target.session).length === 0) {
    return <TrainingState kind="empty" title={t('training.live.emptyTitle')} body={t('training.live.emptyBody')} onBack={goBack} />;
  }
  setHeld({ session: target.session, planId: target.planId, logId: target.logId });
  return <TrainingState kind="pending" />;
}
