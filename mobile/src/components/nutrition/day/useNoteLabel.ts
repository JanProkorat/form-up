import { useTranslation } from 'react-i18next';

import { coveredCollaborations } from '@/components/today/collaborationRoles';
import { useCollaborations } from '@/hooks/useCollaborations';

/** "Jana's note" when the nutritionist is known by name, otherwise a generic label. */
export function useNoteLabel(): string {
  const { t } = useTranslation();
  const collaborations = useCollaborations();
  const name = coveredCollaborations(collaborations.data ?? [])
    .filter((entry) => entry.roles.includes('Nutritionist'))
    .map((entry) => (entry.collaboration.professionalName ?? '').trim().split(/\s+/)[0] ?? '')
    .find((first) => first !== '');
  return name ? t('nutritionDay.note.from', { name }) : t('nutritionDay.note.generic');
}
