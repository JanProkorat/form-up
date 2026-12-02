import { LinkCapabilityScope } from '@/api/generated';
import type { PendingItems, PendingQuestionnaire, SubmittedByCoach } from '@/api/questionnaires';

import type { CoachRole } from './collaborationRoles';

/** The role a questionnaire was sent for; null when it has no plan type (or covers both). */
export const scopeRole = (scope: LinkCapabilityScope | undefined): CoachRole | null => {
  if (scope === LinkCapabilityScope.TrainingOnly) return 'Trainer';
  if (scope === LinkCapabilityScope.NutritionOnly) return 'Nutritionist';
  return null;
};

export type QuestionnaireStatus = { pending: PendingQuestionnaire | undefined; sent: boolean };
const NONE: QuestionnaireStatus = { pending: undefined, sent: false };

/** The oldest questionnaire waiting, or whether one was sent, for this coach link. `role`: a role to match, null for unscoped, undefined for any. */
export function questionnaireStatus(
  pending: PendingItems | undefined,
  submitted: readonly SubmittedByCoach[] | undefined,
  linkId: string | undefined,
  role: CoachRole | null | undefined,
): QuestionnaireStatus {
  if (linkId === undefined) return NONE;
  const matches = (scope: LinkCapabilityScope | undefined) => role === undefined || scopeRole(scope) === role;
  const item = (pending?.questionnaires ?? []).find(
    (entry) => entry.linkPublicId === linkId && matches(entry.scope),
  );
  const isSent =
    item === undefined &&
    (submitted ?? []).some(
      (coach) => coach.linkPublicId === linkId && (coach.responses ?? []).some((r) => matches(r.scope)),
    );
  return { pending: item, sent: isSent };
}

/** The pending forms a coach progress card shows as steps: one for a single role, else one unscoped plus one per role. */
export function cardPendingForms(
  pending: PendingItems | undefined,
  linkId: string | undefined,
  covered: readonly CoachRole[],
): PendingQuestionnaire[] {
  const statuses =
    covered.length === 1
      ? [questionnaireStatus(pending, undefined, linkId, undefined)]
      : [null, ...covered].map((role) => questionnaireStatus(pending, undefined, linkId, role));
  return statuses.flatMap((status) => (status.pending ? [status.pending] : []));
}
