import { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';

import { useFullTrainingPlan } from '@/hooks/useFullTrainingPlan';
import { useTodayTrainingSession } from '@/hooks/useTodayTrainingSession';

import { findSession, fromSessionDto, isGuid } from './model';
import type { PlannedSession } from './model';

/**
 * The session a training route points at: `sessionId` plus the `planId` it was opened with, falling back to
 * today's plan when the plan id is missing (a link). `session` is undefined while loading and when not found.
 */
export function useSessionTarget() {
  const params = useLocalSearchParams<{ sessionId?: string; planId?: string; logId?: string }>();
  const sessionId = isGuid(params.sessionId) ? params.sessionId : undefined;
  const needsToday = !isGuid(params.planId);
  const today = useTodayTrainingSession();
  const planId = isGuid(params.planId) ? params.planId : needsToday ? today.data?.planId : undefined;
  const plan = useFullTrainingPlan(planId);
  const dto = sessionId ? findSession(plan.data, sessionId) : undefined;
  const session: PlannedSession | undefined = useMemo(() => (dto ? fromSessionDto(dto) : undefined), [dto]);

  return {
    sessionId,
    planId,
    logId: params.logId,
    plan,
    session,
    runsUntil: plan.data?.runsUntil,
    /** True while the plan id or the plan itself is still loading. */
    pending: needsToday ? today.isPending || (planId !== undefined && plan.isPending) : plan.isPending,
    /** The query to report an error from. */
    failed: needsToday && !planId ? today : plan,
    weekNumber: sessionId ? (plan.data?.weeks ?? []).find((week) => (week.sessions ?? []).some((s) => s.sessionId === sessionId))?.weekNumber : undefined,
  };
}
