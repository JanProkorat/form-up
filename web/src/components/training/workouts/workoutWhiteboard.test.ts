import { beforeAll, describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { MovementType, SetType, WorkoutFormat, WorkoutScoring, type SessionExercise, type WodConfig } from '@/api/generated';
import i18n from '@/i18n';
import { draftFromResponse, setFormatField, setScoring } from '@/components/training/workouts/editor/workoutEditorModel';
import { whiteboardOf } from '@/components/training/workouts/workoutWhiteboard';
import { workoutDetail } from '@/test/msw/workouts';

const t = i18n.t as TFunction;

function step(name: string, overrides: Partial<SessionExercise> = {}, target: Record<string, number> = { reps: 10 }): SessionExercise {
  return {
    exerciseId: `i-${name}`,
    exerciseExternalId: `e-${name}`,
    exerciseName: name,
    movementType: MovementType.Reps,
    sets: [{ setNumber: 1, type: SetType.Normal, ...target }],
    ...overrides,
  };
}

function draftOf(format: WorkoutFormat, exercises: SessionExercise[], config: WodConfig = {}, extra: { restBetweenExercisesSeconds?: number } = {}) {
  return draftFromResponse(
    workoutDetail({ defaultFormat: format, defaultFormatConfig: config, defaultExercises: exercises.map((item, index) => ({ ...item, order: index + 1 })), ...extra }),
  );
}

const forTimeSteps = () => [
  step('air bike', { movementType: MovementType.Time }, { durationSeconds: 45 }),
  step('strict press'),
  step('knee raise'),
  step('squat'),
];

describe('whiteboardOf', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('reads like the board: rounds, steps with their targets, then the cap', () => {
    const draft = draftOf(WorkoutFormat.ForTime, forTimeSteps(), { totalRounds: 3, timeCapSeconds: 480, scoring: WorkoutScoring.None });
    const board = whiteboardOf(draft, t);
    expect(board.line).toBe('3 rounds · 45 s air bike, 10 strict press, 10 knee raise, 10 squat · cap 8 min');
    expect(board.sentence).toBe(
      'Go through the steps 3 times, no rest. Stop at 8 min even if unfinished. Nothing to record — the client just marks it done.',
    );
  });

  it('updates with every edit', () => {
    const draft = draftOf(WorkoutFormat.ForTime, forTimeSteps(), { totalRounds: 3, timeCapSeconds: 480 });
    expect(whiteboardOf(setFormatField(draft, 'rounds', '5'), t).line).toMatch(/^5 rounds · /);
    expect(whiteboardOf(setFormatField(draft, 'timeCap', ''), t).line).not.toContain('cap');
    expect(whiteboardOf(setFormatField(setFormatField(draft, 'rounds', '1'), 'timeCap', '20'), t).line).toBe(
      '45 s air bike, 10 strict press, 10 knee raise, 10 squat · cap 20 min',
    );
    expect(whiteboardOf(setFormatField(draft, 'restBetweenRounds', '30'), t).line).toContain('· rest 30 s · cap 8 min');
    expect(whiteboardOf(setScoring(draft, WorkoutScoring.RoundsAndReps), t).sentence).toContain('The client records rounds and extra reps.');
  });

  it('describes a circuit with its weights and rests', () => {
    const draft = draftOf(
      WorkoutFormat.Standard,
      [
        step('goblet squat', {}, { reps: 12, weightKg: 16 }),
        step('push-up'),
        step('swing', {}, { reps: 15, weightKg: 20 }),
        step('plank', { movementType: MovementType.Time }, { durationSeconds: 30 }),
      ],
      { totalRounds: 4, restBetweenRoundsSeconds: 90, scoring: WorkoutScoring.Sets },
      { restBetweenExercisesSeconds: 15 },
    );
    const board = whiteboardOf(draft, t);
    expect(board.line).toBe('4 rounds · 12 goblet squat 16 kg, 10 push-up, 15 swing 20 kg, 30 s plank · rest 90 s');
    expect(board.sentence).toBe('A circuit: each exercise once per round, 15 s between exercises, 90 s between rounds. The client logs every set.');
  });

  it('describes AMRAP and EMOM, and asks for exercises while there are none', () => {
    expect(whiteboardOf(draftOf(WorkoutFormat.AMRAP, [step('burpee')], { timeCapSeconds: 720 }), t).line).toBe('10 burpee · 12 min');
    expect(whiteboardOf(draftOf(WorkoutFormat.EMOM, [step('swing')], { intervalSeconds: 60, totalRounds: 10 }), t).line).toBe('10 × 60 s · 10 swing');
    expect(whiteboardOf(draftOf(WorkoutFormat.AMRAP, [], { timeCapSeconds: 720 }), t).line).toBe('');
  });

  it('shows a Sets & reps table as sets x reps', () => {
    const exercise = step('bench');
    const sets = [1, 2, 3].map((setNumber) => ({ setNumber, type: SetType.Normal, reps: 8 }));
    expect(whiteboardOf(draftOf(WorkoutFormat.Standard, [{ ...exercise, sets }]), t).line).toBe('3 × 8 bench');
  });
});
