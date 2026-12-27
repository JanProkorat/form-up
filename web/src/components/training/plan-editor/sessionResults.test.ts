import { describe, expect, it } from 'vitest';
import { sessionResult } from '@/components/training/plan-editor/sessionResults';
import { supersetSession } from '@/test/clientTrainingEditor';

describe('sessionResult', () => {
  it('shows each block its own logged sets when a workout repeats an exercise', () => {
    const session = supersetSession();
    const [first] = session.workouts![0]!.exercises!;
    session.workouts![0]!.exercises = [first!, { ...first!, exerciseId: 'i-Press-2', order: 2 }];

    const { blocks } = sessionResult(session, {
      loggedSetsByExerciseInstance: {
        [first!.exerciseId!]: [{ setNumber: 1, actualWeightKg: 100 }],
        'i-Press-2': [{ setNumber: 1, actualWeightKg: 80 }],
      },
    });

    expect(blocks[0]!.exercises.map((exercise) => exercise.logged[0]?.set.actualWeightKg)).toEqual([100, 80]);
  });
});
