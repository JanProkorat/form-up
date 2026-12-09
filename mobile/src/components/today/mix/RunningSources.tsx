import type { ReactNode } from 'react';

import type { GetFullTrainingPlanResponse, GetTodayLogResponse, GetWeekMealLogResponse, GetWeekPlanResponse } from '@/api/generated';
import { macrosOf } from '@/components/nutrition/meal/format';
import { dayMeals, dayPlannedTargets, isoDay } from '@/components/nutrition/plan/model';
import { currentWeekDays, mondayOf } from '@/components/nutrition/tab/model';
import type { PlannedSession } from '@/components/training/model';
import { useFullTrainingPlan } from '@/hooks/useFullTrainingPlan';
import { useNutritionDayLog } from '@/hooks/useNutritionDayLog';
import { useNutritionWeekPlan } from '@/hooks/useNutritionWeekPlan';
import { useTodayMealLog } from '@/hooks/useTodayMealLog';
import { useTodayTrainingSession } from '@/hooks/useTodayTrainingSession';

import { mealStates, todaysSessions } from './runningModel';
import type { MealState } from './runningModel';

/** Training of today: `none` when there is no plan (404) or it cannot be read. */
export type TrainingData =
  | { status: 'pending' | 'none' }
  | { status: 'ready'; planId: string; sessions: PlannedSession[]; plan: GetFullTrainingPlanResponse | undefined };

/** Nutrition of today: the meals with their state and what the week strip needs. */
export type NutritionData =
  | { status: 'pending' | 'none' }
  | {
      status: 'ready';
      meals: MealState[];
      kcalLeft: number | undefined;
      weekNumber: number | undefined;
      week: GetWeekPlanResponse;
      weekStart: string;
      today: string;
      todayLog: GetTodayLogResponse | undefined;
      weekLog: GetWeekMealLogResponse | undefined;
    };

const NONE = { status: 'none' } as const;

type TrainingSourceProps = {
  /** Reads nothing while the client has no running training plan. */
  active: boolean;
  children: (data: TrainingData) => ReactNode;
};

/** Hands today's training sessions to `children`; the queries only run for a running plan. */
export function TrainingSource({ active, children }: TrainingSourceProps) {
  return active ? <ActiveTraining>{children}</ActiveTraining> : <>{children(NONE)}</>;
}

function ActiveTraining({ children }: Pick<TrainingSourceProps, 'children'>) {
  const today = useTodayTrainingSession();
  const planId = today.data?.planId;
  const plan = useFullTrainingPlan(planId);

  if (today.isPending || (planId !== undefined && plan.isPending)) return <>{children({ status: 'pending' })}</>;
  if (!today.data || !planId) return <>{children(NONE)}</>;
  return <>{children({ status: 'ready', planId, sessions: todaysSessions(today.data, plan.data), plan: plan.data })}</>;
}

type NutritionSourceProps = {
  active: boolean;
  /** Device day (`yyyy-MM-dd`), until the server's client-local today is known. */
  deviceToday: string;
  children: (data: NutritionData) => ReactNode;
};

/** Hands today's meals to `children`; the queries only run for a running nutrition plan. */
export function NutritionSource({ active, deviceToday, children }: NutritionSourceProps) {
  return active ? (
    <ActiveNutrition deviceToday={deviceToday}>{children}</ActiveNutrition>
  ) : (
    <>{children(NONE)}</>
  );
}

function ActiveNutrition({ deviceToday, children }: Omit<NutritionSourceProps, 'active'>) {
  const weekPlan = useNutritionWeekPlan();
  const todayLog = useTodayMealLog(true);
  const dayLog = useNutritionDayLog(deviceToday);

  const week = weekPlan.data;
  if (weekPlan.isPending || todayLog.isPending) return <>{children({ status: 'pending' })}</>;
  if (!week) return <>{children(NONE)}</>;

  // The server knows the client's local today; the device date only stands in until it is loaded.
  const today = isoDay(dayLog.data?.today) || deviceToday;
  const weekStart = isoDay(dayLog.data?.weekStartDate) || mondayOf(today);
  const planDay = currentWeekDays(weekStart, week.days).find(({ date }) => date === today)?.day;
  const meals = dayMeals(planDay);
  const target = dayPlannedTargets(meals).dailyKcal;
  const eaten = todayLog.data ? macrosOf(todayLog.data.totalConsumed).kcal : 0;

  return (
    <>
      {children({
        status: 'ready',
        meals: mealStates(meals, todayLog.data),
        kcalLeft: target && target > 0 ? target - eaten : undefined,
        weekNumber: week.weekNumber,
        week,
        weekStart,
        today,
        todayLog: todayLog.data,
        weekLog: dayLog.data,
      })}
    </>
  );
}
