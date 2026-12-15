import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { DragDropProvider } from '@dnd-kit/react';
import SessionLibraryPanel from '@/components/training/sessions/editor/SessionLibraryPanel';
import { serveExercisesApi } from '@/test/exercises';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { workoutDetail } from '@/test/msw/workouts';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { OTHER_AMRAP, OWN_PUSH, TAG_HYPERTROPHY, serveWorkoutsApi } from '@/test/workouts';

function renderPanel(onAddWorkout = vi.fn()) {
  return renderWithProviders(
    [
      {
        path: '/',
        element: (
          <DragDropProvider>
            <SessionLibraryPanel tab="workouts" onTabChange={vi.fn()} addingWorkoutId={null} onAddWorkout={onAddWorkout} onAddExercise={vi.fn()} />
          </DragDropProvider>
        ),
      },
    ],
    { auth: { roles: ['Trainer'] } },
  );
}

const PUSH_DETAIL = workoutDetail({
  templateId: OWN_PUSH.templateId,
  name: OWN_PUSH.name,
  notes: 'Keep two reps in reserve.',
  defaultExercises: [
    { exerciseId: 'x2', exerciseName: 'Overhead press', order: 2, sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }] },
    { exerciseId: 'x1', exerciseName: 'Bench press', order: 1, sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }, { setNumber: 4 }] },
  ],
});

describe('SessionLibraryPanel workout info popover', () => {
  it('opens the workout details on a row click, loads its exercises, and closes on a second click', async () => {
    serveExercisesApi();
    serveWorkoutsApi();
    const details: string[] = [];
    server.use(
      http.get(apiUrl('/training/workout-templates/:templateId'), ({ params }) => {
        details.push(String(params.templateId));
        return HttpResponse.json(PUSH_DETAIL);
      }),
    );
    const { user } = renderPanel();

    const open = await screen.findByRole('button', { name: `Show details of ${OWN_PUSH.name}` });
    expect(details).toEqual([]);
    await user.click(open);

    const popover = await screen.findByTestId('workout-info');
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(within(popover).getByText('Sets & reps · 4 exercises · 14 sets')).toBeInTheDocument();
    expect(within(popover).getByText('Chest')).toBeInTheDocument();
    expect(within(popover).getByText('Shoulders')).toBeInTheDocument();
    expect(within(popover).getByText('Barbell')).toBeInTheDocument();
    expect(within(popover).getByText(TAG_HYPERTROPHY.name ?? '')).toBeInTheDocument();
    expect(await within(popover).findByText('Keep two reps in reserve.')).toBeInTheDocument();
    expect(within(popover).getAllByTestId('workout-info-exercise').map((row) => row.textContent)).toEqual([
      '1Bench press4 sets',
      '2Overhead press3 sets',
    ]);
    expect(details).toEqual([OWN_PUSH.templateId]);

    await user.click(open);
    await waitFor(() => expect(screen.queryByTestId('workout-info')).not.toBeInTheDocument());
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });

  it("names another trainer's workout's owner, offers a retry when the exercises fail, and X closes onto the row", async () => {
    serveExercisesApi();
    serveWorkoutsApi();
    let calls = 0;
    server.use(
      http.get(apiUrl('/training/workout-templates/:templateId'), () => {
        calls += 1;
        if (calls === 1) return new HttpResponse(null, { status: 500 });
        return HttpResponse.json(
          workoutDetail({ templateId: OTHER_AMRAP.templateId, defaultExercises: [{ exerciseId: 'x3', exerciseName: 'Burpee', order: 1, sets: [{ setNumber: 1 }] }] }),
        );
      }),
    );
    const { user } = renderPanel();

    const open = await screen.findByRole('button', { name: `Show details of ${OTHER_AMRAP.name}` });
    await user.click(open);
    const popover = await screen.findByTestId('workout-info');
    expect(within(popover).getByText('By Pat Example')).toBeInTheDocument();
    await user.click(await within(popover).findByRole('button', { name: 'Try again' }));
    // A round format plans one target per step, so no per-exercise set count.
    expect(await within(popover).findByTestId('workout-info-exercise')).toHaveTextContent(/^1Burpee$/);

    await user.click(within(popover).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('workout-info')).not.toBeInTheDocument());
    expect(open).toHaveFocus();
  });

  it('"+" adds the workout without opening its details', async () => {
    serveExercisesApi();
    serveWorkoutsApi();
    const onAdd = vi.fn();
    const { user } = renderPanel(onAdd);

    await user.click(await screen.findByRole('button', { name: `Add ${OWN_PUSH.name}` }));
    expect(onAdd).toHaveBeenCalledWith(OWN_PUSH.templateId);
    expect(screen.queryByTestId('workout-info')).not.toBeInTheDocument();
  });
});
