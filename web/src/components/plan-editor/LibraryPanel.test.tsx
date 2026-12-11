import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { DragDropProvider } from '@dnd-kit/react';
import { RecipeVisibility, type RecipeSummaryDto } from '@/api/generated';
import LibraryPanel from '@/components/plan-editor/LibraryPanel';
import { installIntersectionObserver, intersectAll, uninstallIntersectionObserver } from '@/test/intersectionObserver';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const PAGE_SIZE = 25;

function recipe(n: number): RecipeSummaryDto {
  return {
    recipeId: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    name: `Recipe ${n}`,
    foodCount: 1,
    totalNutrients: { kcal: 300, protein: 10, carbs: 50, fat: 5 },
    visibility: RecipeVisibility.Public,
    isOwnedByCurrentUser: false,
    isSystem: true,
    version: 1,
    servings: 1,
    mealTypes: [],
    foodCategories: [],
    tags: [],
  };
}

/** Serves 25 recipes per page out of `total`, and an empty ingredients list. Returns the recipe requests. */
function serveLibrary(total: number) {
  const searches: URL[] = [];
  server.use(
    http.get(apiUrl('/recipes'), ({ request }) => {
      const url = new URL(request.url);
      searches.push(url);
      const page = Number(url.searchParams.get('page'));
      const count = Math.max(0, Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE));
      const recipes = Array.from({ length: count }, (_, index) => recipe((page - 1) * PAGE_SIZE + index + 1));
      return HttpResponse.json({ recipes, totalCount: total, page, pageSize: PAGE_SIZE });
    }),
    http.get(apiUrl('/foods/search'), () => HttpResponse.json({ foods: [], totalCount: 0, page: 1, pageSize: PAGE_SIZE })),
  );
  return searches;
}

function renderPanel() {
  return renderWithProviders(
    [
      {
        path: '/',
        element: (
          <DragDropProvider>
            <LibraryPanel canAdd disabled={false} onAdd={vi.fn()} />
          </DragDropProvider>
        ),
      },
    ],
    { auth: { roles: ['Nutritionist'] } },
  );
}

describe('plan editor LibraryPanel infinite loading', () => {
  beforeEach(installIntersectionObserver);
  afterEach(uninstallIntersectionObserver);

  it('lists past the first 25 recipes as the end of the list scrolls into view, then stops', async () => {
    const searches = serveLibrary(60);
    renderPanel();

    expect(await screen.findByText('Recipe 25')).toBeInTheDocument();
    expect(screen.queryByText('Recipe 26')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Recipes/ })).toHaveTextContent('60');

    act(() => intersectAll());
    expect(await screen.findByText('Recipe 50')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('library-load-more')).toBeInTheDocument());
    act(() => intersectAll());
    expect(await screen.findByText('Recipe 60')).toBeInTheDocument();

    await waitFor(() => expect(screen.queryByTestId('library-load-more')).not.toBeInTheDocument());
    expect(screen.getAllByTestId('library-card')).toHaveLength(60);
    expect(searches.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3']);
  });

  it('starts over at page one, scrolled to the top, when the search changes', async () => {
    const searches = serveLibrary(60);
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo');
    const { user } = renderPanel();

    await screen.findByText('Recipe 25');
    act(() => intersectAll());
    await screen.findByText('Recipe 50');

    scrollTo.mockClear();
    await user.type(screen.getByRole('searchbox'), 'oat');
    await waitFor(() => expect(searches.at(-1)?.searchParams.get('search')).toBe('oat'));
    expect(searches.at(-1)?.searchParams.get('page')).toBe('1');
    await waitFor(() => expect(screen.queryByText('Recipe 50')).not.toBeInTheDocument());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});
