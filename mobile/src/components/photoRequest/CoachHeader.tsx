import { useTranslation } from 'react-i18next';

import { CoachTag } from '@/components/questionnaire/CoachTag';

import type { RequestCoach } from './hooks';

type CoachHeaderProps = {
  coach: RequestCoach | null;
};

/** The coach behind a request: tinted initials avatar with "Name · Role". */
export function CoachHeader({ coach }: CoachHeaderProps) {
  const { t } = useTranslation();
  const name = coach?.name || t(`photoRequest.coachFallback.${coach?.role ?? 'other'}`);
  const shown = coach?.first || name;
  const caption = coach?.role ? `${shown} · ${t(`invites.roles.${coach.role}`)}` : shown;

  return <CoachTag name={coach?.name} area={coach?.role === 'Trainer' ? 'training' : 'nutrition'} caption={caption} />;
}
