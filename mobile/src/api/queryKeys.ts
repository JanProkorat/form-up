/** Query key of the signed-in user's profile; a leaf module so the API client can use it without a cycle. */
export const PROFILE_QUERY_KEY = ['me'] as const;

/** Prefix of every training query, so one invalidation covers today, the plan and the logs. */
export const TRAINING_KEY = ['training'] as const;
/** Today's planned sessions (GET /client/training/plan/today). */
export const TRAINING_TODAY_KEY = [...TRAINING_KEY, 'today'] as const;
/** One training plan with its published weeks. */
export const trainingPlanKey = (planId: string) => [...TRAINING_KEY, 'plan', planId] as const;
/** One workout log. */
export const workoutLogKey = (logId: string) => [...TRAINING_KEY, 'log', logId] as const;
/** The client's finished workouts (history). */
export const WORKOUT_LOGS_KEY = [...TRAINING_KEY, 'logs'] as const;
