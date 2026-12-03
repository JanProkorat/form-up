import type { ClientDashboardItem } from '@/api/dashboard';

/** A client is quiet once their last activity is this many days old. */
export const QUIET_AFTER_DAYS = 5;
const LIST_SIZE = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface QuietClient {
  client: ClientDashboardItem;
  /** Whole days since the last activity; null when the client never logged anything. */
  daysSince: number | null;
}

export interface ClientActivitySummary {
  /** Mean plan compliance, rounded; null when no client qualifies. */
  averageCompliance: number | null;
  workoutsCompleted: number;
  /** Null when no client has a training plan to plan workouts for. */
  workoutsPlanned: number | null;
  quiet: QuietClient[];
  streaks: ClientDashboardItem[];
}

/** A client counts once they are live and have at least one plan in a domain the link grants. */
function hasPlan(client: ClientDashboardItem): boolean {
  return client.isActive && ((client.activeNutritionPlansCount ?? 0) > 0 || client.hasActiveTrainingPlan === true);
}

/** Null when no client has a plan: the card then shows its empty copy. */
export function summarizeClientActivity(clients: ClientDashboardItem[], now: Date): ClientActivitySummary | null {
  const eligible = clients.filter(hasPlan);
  if (eligible.length === 0) {
    return null;
  }

  const averageCompliance = Math.round(
    eligible.reduce((sum, client) => sum + client.compliancePercent, 0) / eligible.length,
  );

  let workoutsCompleted = 0;
  let workoutsPlanned = 0;
  let anyPlanned = false;
  for (const client of eligible) {
    if (client.workoutsPlanned !== null) {
      anyPlanned = true;
      workoutsPlanned += client.workoutsPlanned;
      workoutsCompleted += client.workoutsCompleted ?? 0;
    }
  }

  const quiet = eligible
    .map<QuietClient>((client) => {
      if (client.lastActivityAt === null) {
        return { client, daysSince: null };
      }
      return { client, daysSince: Math.floor((now.getTime() - new Date(client.lastActivityAt).getTime()) / DAY_MS) };
    })
    .filter((entry) => entry.daysSince === null || entry.daysSince >= QUIET_AFTER_DAYS)
    // Never-active clients first, then the longest silent.
    .sort((a, b) => (b.daysSince ?? Number.POSITIVE_INFINITY) - (a.daysSince ?? Number.POSITIVE_INFINITY))
    .slice(0, LIST_SIZE);

  const streaks = eligible
    .filter((client) => client.currentStreak > 0)
    .sort((a, b) => b.currentStreak - a.currentStreak)
    .slice(0, LIST_SIZE);

  return {
    averageCompliance,
    workoutsCompleted,
    workoutsPlanned: anyPlanned ? workoutsPlanned : null,
    quiet,
    streaks,
  };
}
