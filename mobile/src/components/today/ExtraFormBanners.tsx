import type { Collaboration } from '@/api/collaborations';
import { usePendingQuestionnaires } from '@/hooks/usePendingQuestionnaires';

import type { CoachRole } from './collaborationRoles';
import { fillableForms, formKey } from './pendingForms';
import { cardPendingForms } from './progressForms';
import { QuestionnaireBanner } from './QuestionnaireBanner';

type ExtraFormBannersProps = {
  /** The collaborations the progress cards show, with the roles each covers. */
  progress: readonly { collaboration: Collaboration; roles: readonly CoachRole[] }[];
};

/** A banner for every pending form the progress cards do not already show as a step. */
export function ExtraFormBanners({ progress }: ExtraFormBannersProps) {
  const { data } = usePendingQuestionnaires();
  const shown = new Set(
    progress.flatMap((entry) => cardPendingForms(data, entry.collaboration.publicId, entry.roles).map(formKey)),
  );
  return (
    <>
      {fillableForms(data?.questionnaires)
        .filter((item) => !shown.has(formKey(item)))
        .map((item) => (
          <QuestionnaireBanner key={formKey(item)} item={item} />
        ))}
    </>
  );
}
