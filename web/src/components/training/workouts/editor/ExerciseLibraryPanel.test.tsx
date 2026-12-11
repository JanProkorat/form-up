import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { DragDropProvider } from '@dnd-kit/react';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { serveExercisesApi } from '@/test/exercises';
import { renderWithProviders } from '@/test/render';

function renderPanel() {
  return renderWithProviders(
    [
      {
        path: '/',
        element: (
          <DragDropProvider>
            <ExerciseLibraryPanel readOnly={false} onAdd={vi.fn()} />
          </DragDropProvider>
        ),
      },
    ],
    { auth: { roles: ['Trainer'] } },
  );
}

async function openPopup(user: ReturnType<typeof renderPanel>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Filters' }));
  return screen.findByTestId('library-filters');
}

describe('ExerciseLibraryPanel filter popup', () => {
  it('has one filter button instead of quick chips, and no filters until one is picked', async () => {
    const api = serveExercisesApi({ totalCount: 7 });
    const { user } = renderPanel();

    expect(await screen.findByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Strength' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('library-filter-count')).not.toBeInTheDocument();

    const popup = await openPopup(user);
    expect(within(popup).getByRole('group', { name: 'Category' })).toBeInTheDocument();
    expect(within(popup).getByRole('group', { name: 'Owner' })).toBeInTheDocument();
    expect(within(popup).queryByRole('button', { name: 'All' })).not.toBeInTheDocument();
    await waitFor(() => expect(within(popup).getByTestId('library-filters-match')).toHaveTextContent('7exercises match'));
    expect(api.searches[0]?.searchParams.getAll('category')).toEqual([]);
  });

  it('sends the picked category and owner, counts them on the badge, and Clear all resets to page 1', async () => {
    const api = serveExercisesApi({ totalCount: 45 });
    const { user } = renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(api.searches.at(-1)?.searchParams.get('page')).toBe('2'));
    const popup = await openPopup(user);

    await user.click(within(popup).getByRole('button', { name: 'Cardio' }));
    await waitFor(() => expect(api.searches.at(-1)?.searchParams.getAll('category')).toEqual(['Cardio']));
    expect(api.searches.at(-1)?.searchParams.get('page')).toBe('1');

    await user.click(within(popup).getByRole('button', { name: 'Mine' }));
    await waitFor(() => expect(api.searches.at(-1)?.searchParams.getAll('owner')).toEqual(['Mine']));
    expect(api.searches.at(-1)?.searchParams.getAll('category')).toEqual(['Cardio']);
    expect(screen.getByTestId('library-filter-count')).toHaveTextContent('2');

    await user.click(within(popup).getByTestId('library-filters-clear'));
    await waitFor(() => expect(api.searches.at(-1)?.searchParams.getAll('category')).toEqual([]));
    expect(api.searches.at(-1)?.searchParams.getAll('owner')).toEqual([]);
    expect(screen.queryByTestId('library-filter-count')).not.toBeInTheDocument();
  });
});
