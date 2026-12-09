import { useMutation, useQueryClient } from '@tanstack/react-query';

import { FOOD_SEARCH_KEY } from '@/api/foods';
import type { CreateOwnFoodRequest } from '@/api/generated';
import { createOwnFood } from '@/api/nutrition';

/** Creates the client's own food; it needs a connection, so it is not queued offline. */
export function useCreateOwnFood() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateOwnFoodRequest) => createOwnFood(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FOOD_SEARCH_KEY });
    },
  });
}
