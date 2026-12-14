import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { DragDropProvider } from '@dnd-kit/react';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { type ExerciseDetail, type SearchExercisesResponse } from '@/api/generated';
import { BENCH, SQUAT, TAG_COMPOUND, exerciseSummary, serveExercisesApi } from '@/test/exercises';
import { installIntersectionObserver, intersectAll, uninstallIntersectionObserver } from '@/test/intersectionObserver';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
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

/** Serves 20 exercises per page out of `total`, each with its own id and a name carrying its page. */
function servePagedExercises(total: number, failing: { page?: number } = {}) {
  const searches: URL[] = [];
  server.use(
    http.get(apiUrl('/exercises/search'), ({ request }) => {
      const url = new URL(request.url);
      searches.push(url);
      const page = Number(url.searchParams.get('page'));
      if (page === failing.page) {
        return new HttpResponse(null, { status: 500 });
      }
      const count = Math.max(0, Math.min(20, total - (page - 1) * 20));
      const exercises = Array.from({ length: count }, (_, index) => {
        const n = (page - 1) * 20 + index + 1;
        return exerciseSummary({ exerciseId: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: `Exercise ${n}`, rawName: `Exercise ${n}` });
      });
      const body: SearchExercisesResponse = { exercises, totalCount: total, page, pageSize: 20 };
      return HttpResponse.json(body);
    }),
  );
  return searches;
}

describe('ExerciseLibraryPanel infinite loading', () => {
  beforeEach(installIntersectionObserver);
  afterEach(uninstallIntersectionObserver);

  it('appends the next page when the end of the list scrolls into view, and stops at the last one', async () => {
    const searches = servePagedExercises(45);
    renderPanel();

    expect(await screen.findByText('Exercise 20')).toBeInTheDocument();
    expect(screen.queryByText('Exercise 21')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();

    act(() => intersectAll());
    expect(await screen.findByText('Exercise 40')).toBeInTheDocument();
    expect(screen.getByText('Exercise 1')).toBeInTheDocument();
    expect(searches.map((url) => url.searchParams.get('page'))).toEqual(['1', '2']);

    await waitFor(() => expect(screen.getByTestId('library-load-more')).toBeInTheDocument());
    act(() => intersectAll());
    expect(await screen.findByText('Exercise 45')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('library-load-more')).not.toBeInTheDocument());
    expect(screen.getAllByTestId('library-exercise')).toHaveLength(45);
    expect(searches).toHaveLength(3);
  });

  it('keeps the loaded rows when the next page fails, and retries only that page from Load more', async () => {
    const failing = { page: 2 as number | undefined };
    const searches = servePagedExercises(45, failing);
    const { user } = renderPanel();

    await screen.findByText('Exercise 20');
    act(() => intersectAll());

    const loadMore = await screen.findByRole('button', { name: 'Load more' });
    expect(screen.getByText('Exercise 1')).toBeInTheDocument();
    expect(screen.getByText('Exercise 20')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load the exercises.")).not.toBeInTheDocument();

    failing.page = undefined;
    await user.click(loadMore);
    expect(await screen.findByText('Exercise 40')).toBeInTheDocument();
    expect(screen.getByText('Exercise 1')).toBeInTheDocument();
    expect(searches.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '2']);
  });

  it('starts over at page one, scrolled to the top, when the search changes', async () => {
    const searches = servePagedExercises(45);
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo');
    const { user } = renderPanel();

    await screen.findByText('Exercise 20');
    act(() => intersectAll());
    await screen.findByText('Exercise 40');

    scrollTo.mockClear();
    await user.type(screen.getByRole('searchbox'), 'squat');
    await waitFor(() => expect(searches.at(-1)?.searchParams.get('q')).toBe('squat'));
    expect(searches.at(-1)?.searchParams.get('page')).toBe('1');
    await waitFor(() => expect(screen.queryByText('Exercise 40')).not.toBeInTheDocument());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});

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

  it('sends the picked category and owner and counts them on the badge', async () => {
    const api = serveExercisesApi({ totalCount: 45 });
    const { user } = renderPanel();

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

describe('ExerciseLibraryPanel info popover', () => {
  it('opens the exercise details on a row click, loads its steps, and closes on a second click', async () => {
    serveExercisesApi({ exercises: [BENCH] });
    const details: string[] = [];
    server.use(
      http.get(apiUrl('/exercises/:exerciseId'), ({ params }) => {
        if (params.exerciseId === 'search') return undefined;
        details.push(String(params.exerciseId));
        const body: ExerciseDetail = {
          ...BENCH,
          description: 'Press the bar from the chest.',
          instructionSteps: ['Lie on the bench', 'Lower the bar to the chest'],
        };
        return HttpResponse.json(body);
      }),
    );
    const { user } = renderPanel();

    const open = await screen.findByRole('button', { name: 'Show details of Bench press' });
    expect(details).toEqual([]);
    await user.click(open);

    const popover = await screen.findByTestId('exercise-info');
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(within(popover).getByText('Strength')).toBeInTheDocument();
    expect(within(popover).getByText('Chest')).toBeInTheDocument();
    expect(within(popover).getByText('Triceps')).toBeInTheDocument();
    expect(within(popover).getByText('Bench')).toBeInTheDocument();
    expect(within(popover).getByText(TAG_COMPOUND.name ?? '')).toBeInTheDocument();
    expect(within(popover).getByRole('link', { name: 'Watch video' })).toHaveAttribute('href', BENCH.videoUrl);
    expect(await within(popover).findByText('Press the bar from the chest.')).toBeInTheDocument();
    expect(within(popover).getAllByTestId('exercise-info-step').map((step) => step.textContent)).toEqual([
      '1Lie on the bench',
      '2Lower the bar to the chest',
    ]);
    expect(details).toEqual([BENCH.exerciseId]);

    await user.click(open);
    await waitFor(() => expect(screen.queryByTestId('exercise-info')).not.toBeInTheDocument());
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });

  it('offers a retry when the steps fail to load, and the X closes it back onto the row', async () => {
    serveExercisesApi({ exercises: [SQUAT] });
    let calls = 0;
    server.use(
      http.get(apiUrl('/exercises/:exerciseId'), ({ params }) => {
        if (params.exerciseId === 'search') return undefined;
        calls += 1;
        if (calls === 1) return new HttpResponse(null, { status: 500 });
        const body: ExerciseDetail = { ...SQUAT, instructionSteps: ['Squat down'] };
        return HttpResponse.json(body);
      }),
    );
    const { user } = renderPanel();

    const open = await screen.findByRole('button', { name: 'Show details of Barbell back squat' });
    await user.click(open);
    const popover = await screen.findByTestId('exercise-info');
    expect(within(popover).queryByRole('link', { name: 'Watch video' })).not.toBeInTheDocument();
    await user.click(await within(popover).findByRole('button', { name: 'Try again' }));
    expect(await within(popover).findByText('Squat down')).toBeInTheDocument();

    await user.click(within(popover).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('exercise-info')).not.toBeInTheDocument());
    expect(open).toHaveFocus();
  });
});
