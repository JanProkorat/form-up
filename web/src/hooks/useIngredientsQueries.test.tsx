import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { useDeleteFoodTag, useUpdateFoodTag } from '@/hooks/useIngredientsQueries';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

const TAG_ID = 'a0000000-0000-4000-8000-000000000001';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const invalidatedKeys = () => invalidate.mock.calls.map(([filters]) => filters?.queryKey);
  return { wrapper, invalidatedKeys };
}

// A tag's name and colour are copied onto every tagged row, so renaming or deleting it must refresh every list it shows on.
describe('food tag mutations refresh the lists the tag shows on', () => {
  it('refreshes ingredients, recipes, exercises and workouts after an update', async () => {
    server.use(
      http.put(apiUrl(`/trainer/food-tags/${TAG_ID}`), () =>
        HttpResponse.json({ tagId: TAG_ID, name: 'Rehab', colorHex: '#10b981' }),
      ),
    );
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useUpdateFoodTag(), { wrapper });

    result.current.mutate({ tagId: TAG_ID, request: { name: 'Rehab', colorHex: '#10B981' } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidatedKeys()).toEqual(
      expect.arrayContaining([['foodTags'], ['ingredients'], ['recipes'], ['exercises'], ['workouts']]),
    );
  });

  it('refreshes ingredients, recipes, exercises and workouts after a delete', async () => {
    server.use(http.delete(apiUrl(`/trainer/food-tags/${TAG_ID}`), () => new HttpResponse(null, { status: 204 })));
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useDeleteFoodTag(), { wrapper });

    result.current.mutate(TAG_ID);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidatedKeys()).toEqual(
      expect.arrayContaining([['foodTags'], ['ingredients'], ['recipes'], ['exercises'], ['workouts']]),
    );
  });
});
