import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { CreateFoodTagRequest } from '@/api/generated';
import ExercisesPage from '@/pages/ExercisesPage';
import { BENCH, TAG_COMPOUND, TAG_REHAB, serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http, problem } from '@/test/msw/handlers';
import { exerciseDetail, serveExerciseDrawerApi } from '@/test/msw/exerciseDrawer';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };

function lastSearch(api: { searches: URL[] }): URL {
  const url = api.searches.at(-1);
  if (!url) {
    throw new Error('no search request was sent');
  }
  return url;
}

describe('ExercisesPage', () => {
  it('lists the exercises with muscles, equipment, category, tags and library, and shows the total', async () => {
    serveExercisesApi({ totalCount: 412 });
    renderWithProviders(<ExercisesPage />, trainer);

    const row = (await screen.findByText('Bench press')).closest('tr');
    expect(row).not.toBeNull();
    const bench = within(row as HTMLElement);
    expect(bench.getByText('Chest')).toBeInTheDocument();
    expect(bench.getByText('Triceps')).toBeInTheDocument();
    expect(bench.getByText('Barbell')).toBeInTheDocument();
    expect(bench.getByText('Bench')).toBeInTheDocument();
    expect(bench.getByText('Strength')).toBeInTheDocument();
    expect(bench.getByText('Compound')).toBeInTheDocument();
    expect(bench.getByText('Mine')).toBeInTheDocument();
    expect(screen.getByText('Viewing 2 of 412')).toBeInTheDocument();
    expect(screen.queryByText(/main muscles/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/also worked/i)).not.toBeInTheDocument();
  });

  it('labels a row Video only when it has a video, not for a picture-only thumbnail', async () => {
    serveExercisesApi();
    renderWithProviders(<ExercisesPage />, trainer);

    const benchRow = (await screen.findByText('Bench press')).closest('tr') as HTMLElement;
    const squatRow = screen.getByText('Barbell back squat').closest('tr') as HTMLElement;
    expect(within(benchRow).getByText('Video')).toBeInTheDocument();
    expect(within(squatRow).queryByText('Video')).not.toBeInTheDocument();
  });

  it('asks the server to sort by Name ascending, then sorts by the clicked header from page 1', async () => {
    const api = serveExercisesApi();
    const { user } = renderWithProviders(<ExercisesPage />, { ...trainer, initialEntries: ['/exercises?page=3'] });

    await screen.findByText('Bench press');
    expect(lastSearch(api).searchParams.get('sortBy')).toBe('Name');
    expect(lastSearch(api).searchParams.get('sortDirection')).toBe('Ascending');
    expect(lastSearch(api).searchParams.get('page')).toBe('3');

    await user.click(screen.getByRole('button', { name: 'Sort by Category' }));
    await waitFor(() => expect(lastSearch(api).searchParams.get('sortBy')).toBe('Category'));
    expect(lastSearch(api).searchParams.get('sortDirection')).toBe('Ascending');
    expect(lastSearch(api).searchParams.get('page')).toBe('1');

    await user.click(screen.getByRole('button', { name: 'Sort by Category' }));
    await waitFor(() => expect(lastSearch(api).searchParams.get('sortDirection')).toBe('Descending'));
    expect(lastSearch(api).searchParams.get('sortBy')).toBe('Category');
  });

  it('sends the filters to the search and returns to page 1 when one changes', async () => {
    const api = serveExercisesApi();
    const { user } = renderWithProviders(<ExercisesPage />, { ...trainer, initialEntries: ['/exercises?page=3'] });

    await screen.findByText('Bench press');
    expect(lastSearch(api).searchParams.get('page')).toBe('3');

    await user.click(screen.getByRole('button', { name: 'Equipment' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Barbell' }));

    await waitFor(() => expect(lastSearch(api).searchParams.getAll('equipment')).toEqual(['Barbell']));
    expect(lastSearch(api).searchParams.get('page')).toBe('1');
    expect(screen.getByRole('button', { name: 'Equipment1' })).toBeInTheDocument();
  });

  it('sends several values of one filter as repeated parameters', async () => {
    const api = serveExercisesApi();
    const { user } = renderWithProviders(<ExercisesPage />, trainer);

    await screen.findByText('Bench press');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Strength' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Cardio' }));

    await waitFor(() => expect(lastSearch(api).searchParams.getAll('category')).toEqual(['Cardio', 'Strength']));
    expect(screen.getByRole('button', { name: 'Category2' })).toBeInTheDocument();
  });

  it('reads a legacy single-value URL as a one-item list and drops unknown values one by one', async () => {
    const api = serveExercisesApi();
    renderWithProviders(<ExercisesPage />, {
      ...trainer,
      initialEntries: ['/exercises?body=Chest&equipment=Dumbbells,Nope,Barbell'],
    });

    await screen.findByText('Bench press');
    expect(lastSearch(api).searchParams.getAll('bodyPart')).toEqual(['Chest']);
    expect(lastSearch(api).searchParams.getAll('equipment')).toEqual(['Barbell', 'Dumbbells']);
  });

  it('creates a tag from the Tags filter, reopens the filter and leaves the new tag unselected', async () => {
    const api = serveExercisesApi();
    const created: CreateFoodTagRequest[] = [];
    server.use(
      http.post(apiUrl('/trainer/food-tags'), async ({ request }) => {
        const body = (await request.json()) as CreateFoodTagRequest;
        created.push(body);
        return HttpResponse.json({ tagId: 'a0000000-0000-4000-8000-0000000000aa', ...body }, { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<ExercisesPage />, trainer);

    await screen.findByText('Bench press');
    await user.click(await screen.findByRole('button', { name: 'Tags' }));
    await user.click(await screen.findByRole('button', { name: 'Create tag' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Warm-up');
    await user.click(within(dialog).getByRole('radio', { name: 'Green' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));

    await waitFor(() => expect(created).toEqual([{ name: 'Warm-up', colorHex: '#10B981' }]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create a new tag' })).not.toBeInTheDocument());
    expect(await screen.findByRole('checkbox', { name: 'Compound' })).toBeInTheDocument();
    expect(lastSearch(api).searchParams.getAll('tagIds')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Tags' })).toBeInTheDocument();
  });

  it('answers a duplicate tag name with an error toast and keeps the dialog open and the filter as it was', async () => {
    const api = serveExercisesApi();
    useToastStore.setState({ toasts: [] });
    server.use(http.post(apiUrl('/trainer/food-tags'), () => problem(409, 'FOOD_TAG_NAME_ALREADY_EXISTS')));
    const { user } = renderWithProviders(<ExercisesPage />, {
      ...trainer,
      initialEntries: [`/exercises?tags=${TAG_REHAB.tagId}`],
    });

    await screen.findByText('Bench press');
    await user.click(await screen.findByRole('button', { name: 'Tags1' }));
    await user.click(await screen.findByRole('button', { name: 'Create tag' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Rehab');
    await user.click(within(dialog).getByRole('button', { name: 'Create tag' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toEqual(['A tag with this name already exists.']),
    );
    expect(screen.getByRole('dialog', { name: 'Create a new tag' })).toBeInTheDocument();
    expect(lastSearch(api).searchParams.getAll('tagIds')).toEqual([TAG_REHAB.tagId]);
  });

  it('sends the selected tags as repeated tagIds parameters', async () => {
    const api = serveExercisesApi();
    const { user } = renderWithProviders(<ExercisesPage />, trainer);

    await screen.findByText('Bench press');
    await user.click(await screen.findByRole('button', { name: 'Tags' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Compound' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Rehab' }));

    await waitFor(() => expect(lastSearch(api).searchParams.getAll('tagIds')).toEqual([TAG_COMPOUND.tagId, TAG_REHAB.tagId]));
    expect(lastSearch(api).search).toContain(`tagIds=${TAG_COMPOUND.tagId}&tagIds=${TAG_REHAB.tagId}`);
    expect(lastSearch(api).searchParams.get('page')).toBe('1');
  });

  it('caps the tag filter at 20 and drops the extra ids from a hand-edited URL', async () => {
    const ids = Array.from({ length: 22 }, (_, index) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
    const api = serveExercisesApi();
    renderWithProviders(<ExercisesPage />, { ...trainer, initialEntries: [`/exercises?tags=${ids.join(',')}`] });

    await screen.findByText('Bench press');
    expect(lastSearch(api).searchParams.getAll('tagIds')).toEqual(ids.slice(0, 20));
  });

  it('shows the empty state without a clear action when nothing is filtered', async () => {
    serveExercisesApi({ exercises: [] });
    renderWithProviders(<ExercisesPage />, trainer);

    expect(await screen.findByText('No exercises yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByText('Viewing 0 of 0')).toBeInTheDocument();
  });

  it('offers to clear the filters when a filtered search finds nothing', async () => {
    const api = serveExercisesApi({ exercises: [] });
    const { user } = renderWithProviders(<ExercisesPage />, { ...trainer, initialEntries: ['/exercises?q=zzz&category=Cardio'] });

    expect(await screen.findByText('No exercises match your filters.')).toBeInTheDocument();
    expect(screen.getByText('Viewing 0 of 0')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => expect(lastSearch(api).searchParams.has('q')).toBe(false));
    expect(lastSearch(api).searchParams.has('category')).toBe(false);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('shows an error with Retry, keeps the filters usable, and recovers on retry', async () => {
    serveExercisesApi({
      searchResponder: (call) => (call === 1 ? new HttpResponse(null, { status: 500 }) : undefined),
    });
    const { user } = renderWithProviders(<ExercisesPage />, trainer);

    expect(await screen.findByText("Couldn't load the exercises.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Equipment' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Bench press')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load the exercises.")).not.toBeInTheDocument();
  });

  it('opens an empty drawer for New Exercise and the loaded exercise on a row click', async () => {
    // Registered first so the list's own handler wins for /exercises/search over the detail route.
    serveExerciseDrawerApi({ detail: exerciseDetail({ exerciseId: BENCH.exerciseId }) });
    serveExercisesApi();
    const { user } = renderWithProviders(<ExercisesPage />, trainer);

    await screen.findByText('Bench press');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New Exercise' }));
    expect(await screen.findByRole('heading', { name: 'New Exercise' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByText('Bench press'));
    expect(await screen.findByRole('heading', { name: 'Edit Exercise' })).toBeInTheDocument();
    expect(await screen.findByDisplayValue('Bench press')).toBeInTheDocument();
  });

  it('never requests the tags for a caller without the Trainer role', async () => {
    const api = serveExercisesApi({ coachRoles: ['Nutritionist'] });
    renderWithProviders(<ExercisesPage />, { auth: { roles: ['Nutritionist'] }, initialEntries: [`/exercises?tags=${TAG_COMPOUND.tagId}`] });

    await screen.findByText('Bench press');
    expect(api.tagRequests()).toBe(0);
    expect(screen.queryByRole('button', { name: 'Tags' })).not.toBeInTheDocument();
    // A tag filter left in the URL does not narrow this caller's list either.
    expect(lastSearch(api).searchParams.has('tagIds')).toBe(false);
  });
});
