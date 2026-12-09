import { firstName } from '@/api/collaborations';
import { useCollaborations } from '@/hooks/useCollaborations';

/** The first name of the client's trainer (the first coach when none is a trainer); empty while unknown. */
export function useTrainerName(): string {
  const collaborations = useCollaborations();
  const all = collaborations.data ?? [];
  const trainer = all.find((entry) => entry.role?.includes('Trainer')) ?? all[0];
  return firstName(trainer?.professionalName);
}
