import { useMutation, useQueryClient } from '@tanstack/react-query';

import { COLLABORATIONS_QUERY_KEY, saveShareHistory } from '@/api/collaborations';
import type { Collaboration } from '@/api/collaborations';

type ShareHistoryVariables = { publicId: string; shareHistory: boolean };

const withSharing = (
  collaborations: Collaboration[],
  { publicId, shareHistory }: ShareHistoryVariables,
): Collaboration[] =>
  collaborations.map((collaboration) =>
    collaboration.publicId === publicId ? { ...collaboration, sharesHistory: shareHistory } : collaboration,
  );

/** Saves the per-coach "share my history" choice; flips the switch at once and rolls back on failure. */
export function useShareHistory() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ publicId, shareHistory }: ShareHistoryVariables) =>
      saveShareHistory(publicId, shareHistory),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: COLLABORATIONS_QUERY_KEY });
      const previous = queryClient.getQueryData<Collaboration[]>(COLLABORATIONS_QUERY_KEY);
      if (previous) {
        queryClient.setQueryData(COLLABORATIONS_QUERY_KEY, withSharing(previous, variables));
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(COLLABORATIONS_QUERY_KEY, context.previous);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: COLLABORATIONS_QUERY_KEY }),
  });

  return {
    setShareHistory: mutation.mutate,
    isSaving: mutation.isPending,
    saveFailed: mutation.isError,
    reset: mutation.reset,
  };
}
