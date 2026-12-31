import { useEffect, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { DragDropProvider } from '@dnd-kit/react';
import { MovementType, SetType, WorkoutFormat, type SessionExercise } from '@/api/generated';
import SessionBlocks from '@/components/training/sessions/editor/SessionBlocks';
import { buildUpdateRequest, draftFromDetail, type SessionDraft } from '@/components/training/sessions/editor/sessionEditorModel';
import { sessionDetail } from '@/test/msw/sessions';
import i18n from '@/i18n';
import { renderWithProviders } from '@/test/render';

function exercise(name: string, overrides: Partial<SessionExercise> = {}): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, reps: 10, weightKg: 20, restSeconds: 60 }],
    ...overrides,
  };
}

let latest: SessionDraft;

function Harness({ initial, readOnly = false }: { initial: SessionDraft; readOnly?: boolean }) {
  const [draft, setDraft] = useState(initial);
  useEffect(() => {
    latest = draft;
  }, [draft]);
  return (
    <DragDropProvider>
      <SessionBlocks
        draft={draft}
        readOnly={readOnly}
        invalid={new Set()}
        editingKey={null}
        onEditingChange={() => undefined}
        edit={(update) => setDraft(update)}
        onBrowse={() => undefined}
      />
    </DragDropProvider>
  );
}

function draftOf(overrides: Parameters<typeof sessionDetail>[0]): SessionDraft {
  return draftFromDetail(sessionDetail(overrides));
}

function rowOf(name: string): HTMLElement {
  const row = screen.getAllByTestId('block-row').find((candidate) => within(candidate).queryByText(name));
  if (!row) {
    throw new Error(`No row for ${name}`);
  }
  return row;
}

describe('SessionBlocks row numbers and detail', () => {
  it('puts the target with its unit in the number column of every format', () => {
    const draft = draftOf({
      workouts: [
        {
          workoutId: 'w-amrap',
          order: 1,
          name: 'Conditioning',
          format: WorkoutFormat.AMRAP,
          exercises: [
            exercise('Burpee', { order: 1 }),
            exercise('Plank', {
              order: 2,
              movementType: MovementType.Time,
              sets: [{ setNumber: 1, type: SetType.Normal, durationSeconds: 45 }],
            }),
            exercise('Row', {
              order: 3,
              movementType: MovementType.Distance,
              sets: [{ setNumber: 1, type: SetType.Normal, distanceMeters: 200 }],
            }),
          ],
        },
      ],
    });
    renderWithProviders(<Harness initial={draft} />);
    expect(within(rowOf('Burpee')).getByTestId('block-row-lead')).toHaveTextContent(/^10x$/);
    expect(within(rowOf('Plank')).getByTestId('block-row-lead')).toHaveTextContent(/^45 s$/);
    expect(within(rowOf('Row')).getByTestId('block-row-lead')).toHaveTextContent(/^200 m$/);
  });

  it('shows "sets × target" on the left and weight and rest on the right for a Standard block', () => {
    const draft = draftOf({
      workouts: [
        {
          workoutId: 'w-std',
          order: 1,
          name: 'Strength',
          format: WorkoutFormat.Standard,
          exercises: [
            exercise('Squat', {
              order: 1,
              sets: [1, 2, 3].map((setNumber) => ({ setNumber, type: SetType.Normal, reps: 10, weightKg: 20, restSeconds: 60 })),
            }),
          ],
        },
      ],
    });
    renderWithProviders(<Harness initial={draft} />);
    const row = rowOf('Squat');
    expect(within(row).getByTestId('block-row-lead')).toHaveTextContent(/^3 × 10$/);
    expect(row).toHaveTextContent('20 kg · rest 60 s');
    expect(row).not.toHaveTextContent('sets');
  });

  it('shows no rest text for a rest of zero', () => {
    const draft = draftOf({
      standaloneExercises: [exercise('Squat', { sets: [{ setNumber: 1, type: SetType.Normal, reps: 10, weightKg: 20, restSeconds: 0 }] })],
    });
    renderWithProviders(<Harness initial={draft} />);
    expect(rowOf('Squat')).toHaveTextContent('20 kg');
    expect(rowOf('Squat')).not.toHaveTextContent('rest');
  });

  it('writes a weight with the locale\'s decimal separator and still sends the number', async () => {
    await i18n.changeLanguage('cs');
    try {
      const draft = draftOf({
        standaloneExercises: [exercise('Squat', { sets: [{ setNumber: 1, type: SetType.Normal, reps: 10, weightKg: 32.5 }] })],
      });
      renderWithProviders(<Harness initial={draft} />, { language: 'cs' });
      expect(rowOf('Squat')).toHaveTextContent('32,5 kg');
      expect(buildUpdateRequest(draft, 1).standaloneExercises?.[0]?.sets?.[0]?.weightKg).toBe(32.5);
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('shows ranges when the sets differ, with the unit once', () => {
    const draft = draftOf({
      workouts: [
        {
          workoutId: 'w-range',
          order: 1,
          name: 'Ladder',
          format: WorkoutFormat.Standard,
          exercises: [
            exercise('Press', {
              order: 1,
              sets: [8, 10, 12].map((reps, index) => ({ setNumber: index + 1, type: SetType.Normal, reps, weightKg: 20 + index * 5 })),
            }),
            exercise('Hold', {
              order: 2,
              movementType: MovementType.Time,
              sets: [30, 45].map((durationSeconds, index) => ({ setNumber: index + 1, type: SetType.Normal, durationSeconds })),
            }),
          ],
        },
      ],
    });
    renderWithProviders(<Harness initial={draft} />);
    expect(within(rowOf('Press')).getByTestId('block-row-lead')).toHaveTextContent(/^3 × 8–12$/);
    expect(rowOf('Press')).toHaveTextContent('20–30 kg');
    expect(within(rowOf('Hold')).getByTestId('block-row-lead')).toHaveTextContent(/^2 × 30–45 s$/);
  });

  it('leaves the number column empty when the first set has no value', () => {
    const draft = draftOf({
      workouts: [
        {
          workoutId: 'w-empty',
          order: 1,
          name: 'Open',
          format: WorkoutFormat.Standard,
          exercises: [exercise('Curl', { order: 1, sets: [{ setNumber: 1, type: SetType.Normal }] })],
        },
      ],
    });
    renderWithProviders(<Harness initial={draft} />);
    expect(within(rowOf('Curl')).getByTestId('block-row-lead')).toBeEmptyDOMElement();
  });

  it('shows only the weight on the right of a non-Standard block', () => {
    const draft = draftOf({
      workouts: [{ workoutId: 'w-fort', order: 1, name: 'Sprint', format: WorkoutFormat.ForTime, exercises: [exercise('Thruster', { order: 1 })] }],
    });
    renderWithProviders(<Harness initial={draft} />);
    const row = rowOf('Thruster');
    expect(row).toHaveTextContent('20 kg');
    expect(row).not.toHaveTextContent('sets');
  });
});

describe('SessionBlocks workout block note', () => {
  const workoutDraft = (notes?: string) =>
    draftOf({
      workouts: [{ workoutId: 'w1', order: 1, name: 'Finisher', notes, format: WorkoutFormat.Standard, exercises: [exercise('Swing', { order: 1 })] }],
    });

  it('adds a note to the workout block and sends it with the save', async () => {
    const { user } = renderWithProviders(<Harness initial={workoutDraft()} />);
    await user.click(screen.getByRole('button', { name: 'Add note for the workout Finisher' }));
    await user.type(screen.getByRole('textbox', { name: 'Note for the workout Finisher' }), 'Go heavy');
    expect(latest.blocks[0]?.notes).toBe('Go heavy');
    expect(buildUpdateRequest(latest, 1).workouts?.[0]?.notes).toBe('Go heavy');
  });

  it('edits a saved block note from its chip', async () => {
    const { user } = renderWithProviders(<Harness initial={workoutDraft('Go heavy')} />);
    await user.click(screen.getByRole('button', { name: 'Edit note for the workout Finisher' }));
    await user.type(screen.getByRole('textbox', { name: 'Note for the workout Finisher' }), '!');
    expect(latest.blocks[0]?.notes).toBe('Go heavy!');
  });

  it('shows the chip read-only, without editing or an add button', () => {
    renderWithProviders(<Harness initial={workoutDraft('Go heavy')} readOnly />);
    expect(screen.getByRole('button', { name: 'Edit note for the workout Finisher' })).toBeDisabled();
    expect(screen.getByText('Go heavy')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add note/ })).not.toBeInTheDocument();
  });

  it('shows nothing for a read-only block without a note', () => {
    renderWithProviders(<Harness initial={workoutDraft()} readOnly />);
    expect(screen.queryByRole('button', { name: 'Add note for the workout Finisher' })).not.toBeInTheDocument();
  });

  it('has no block-level note line on an exercise block', () => {
    const draft = draftOf({ standaloneExercises: [exercise('Plank', { order: 1 })] });
    renderWithProviders(<Harness initial={draft} />);
    // Only the row's own note control exists, named after the exercise.
    expect(screen.getAllByRole('button', { name: /^Add note for / })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add note for Plank' })).toBeInTheDocument();
  });
});
