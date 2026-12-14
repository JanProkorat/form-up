import { beforeAll, describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { WorkoutFormat, WorkoutScoring } from '@/api/generated';
import i18n from '@/i18n';
import {
  EMPTY_VALUES,
  SCORING_OPTIONS,
  buildCreateRequest,
  buildWodConfig,
  defaultScoring,
  fieldsForFormat,
  fieldsFromConfig,
  formatSummary,
  isCircuit,
  roundsCount,
  scoringAfterSwitch,
  setupIssues,
  workoutFormSchema,
  workoutMeta,
  type WorkoutFormValues,
} from '@/components/training/workouts/workoutFormatModel';
import { WORKOUT_PRESETS, matchesPreset, presetSetup, type WorkoutPresetId } from '@/components/training/workouts/workoutPresets';

const t = i18n.t as TFunction;

function preset(id: WorkoutPresetId) {
  const found = WORKOUT_PRESETS.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`no preset ${id}`);
  }
  return found;
}

/** The create request the New workout drawer sends after the coach picked `id` and typed a name. */
function requestAfter(id: WorkoutPresetId) {
  const values: WorkoutFormValues = { ...EMPTY_VALUES, name: 'Engine primer', ...presetSetup(preset(id)) };
  expect(workoutFormSchema.safeParse(values).success).toBe(true);
  return buildCreateRequest(values);
}

describe('presets', () => {
  it('fills the drawer request with the preset numbers and what the client records', () => {
    expect(requestAfter('roundsNoScore')).toMatchObject({
      defaultFormat: 'ForTime',
      defaultFormatConfig: { totalRounds: 3, scoring: 'None' },
    });
    expect(requestAfter('circuit')).toMatchObject({
      defaultFormat: 'Standard',
      defaultFormatConfig: { totalRounds: 3, restBetweenRoundsSeconds: 60, scoring: 'Sets' },
      restBetweenExercisesSeconds: 15,
    });
    expect(requestAfter('forTime')).toMatchObject({
      defaultFormat: 'ForTime',
      defaultFormatConfig: { totalRounds: 1, timeCapSeconds: 1200, scoring: 'Time' },
    });
    expect(requestAfter('amrap')).toMatchObject({
      defaultFormat: 'AMRAP',
      defaultFormatConfig: { timeCapSeconds: 720, scoring: 'RoundsAndReps' },
    });
    expect(requestAfter('emom')).toMatchObject({
      defaultFormat: 'EMOM',
      defaultFormatConfig: { intervalSeconds: 60, totalRounds: 10, scoring: 'RepsPerRound' },
    });
  });

  it('leaves out what the preset leaves empty: no cap and no round rest on "Rounds, no score"', () => {
    const config = requestAfter('roundsNoScore').defaultFormatConfig;
    expect(config).not.toHaveProperty('timeCapSeconds');
    expect(config).not.toHaveProperty('restBetweenRoundsSeconds');
    expect(requestAfter('roundsNoScore').restBetweenExercisesSeconds).toBeUndefined();
  });

  it('marks the card that matches the setup as chosen, and none after an edit', () => {
    const setup = presetSetup(preset('circuit'));
    expect(WORKOUT_PRESETS.filter((candidate) => matchesPreset(candidate, setup)).map((candidate) => candidate.id)).toEqual(['circuit']);
    const edited = { ...setup, fields: { ...setup.fields, rounds: '4' } };
    expect(WORKOUT_PRESETS.some((candidate) => matchesPreset(candidate, edited))).toBe(false);
  });
});

describe('what the client records', () => {
  it('offers per format only what the backend allows, the format default first', () => {
    expect(SCORING_OPTIONS[WorkoutFormat.Standard]).toEqual(['Sets', 'Time', 'None']);
    expect(SCORING_OPTIONS[WorkoutFormat.ForTime]).toEqual(['Time', 'RoundsAndReps', 'None']);
    expect(SCORING_OPTIONS[WorkoutFormat.AMRAP]).toEqual(['RoundsAndReps', 'None']);
    expect(SCORING_OPTIONS[WorkoutFormat.EMOM]).toEqual(['RepsPerRound', 'None']);
    expect(SCORING_OPTIONS[WorkoutFormat.Tabata]).toEqual(['RepsPerRound', 'None']);
    expect(defaultScoring(WorkoutFormat.ForTime)).toBe(WorkoutScoring.Time);
  });

  it('keeps a scoring the new format allows and resets the rest to the default (null)', () => {
    expect(scoringAfterSwitch(WorkoutFormat.AMRAP, WorkoutScoring.Sets)).toBeNull();
    expect(scoringAfterSwitch(WorkoutFormat.ForTime, WorkoutScoring.Sets)).toBeNull();
    expect(scoringAfterSwitch(WorkoutFormat.Standard, WorkoutScoring.Time)).toBe(WorkoutScoring.Time);
    expect(scoringAfterSwitch(WorkoutFormat.EMOM, WorkoutScoring.None)).toBe(WorkoutScoring.None);
    expect(scoringAfterSwitch(WorkoutFormat.EMOM, null)).toBeNull();
  });

  it('never writes the default while none is stored, and drops a scoring the format does not allow', () => {
    const fields = fieldsForFormat(WorkoutFormat.ForTime);
    expect(buildWodConfig(WorkoutFormat.ForTime, fields, null)).not.toHaveProperty('scoring');
    expect(buildWodConfig(WorkoutFormat.ForTime, fields, WorkoutScoring.None)).toHaveProperty('scoring', 'None');
    expect(buildWodConfig(WorkoutFormat.AMRAP, fieldsForFormat(WorkoutFormat.AMRAP), WorkoutScoring.Sets)).not.toHaveProperty('scoring');
  });
});

describe('rounds', () => {
  it('reads an empty or invalid round count as one round, and a circuit from two', () => {
    expect(roundsCount(WorkoutFormat.Standard, { rounds: '' })).toBe(1);
    expect(roundsCount(WorkoutFormat.Standard, { rounds: 'x' })).toBe(1);
    expect(roundsCount(WorkoutFormat.AMRAP, { rounds: '5' })).toBe(1);
    expect(isCircuit(WorkoutFormat.Standard, { rounds: '1' })).toBe(false);
    expect(isCircuit(WorkoutFormat.Standard, { rounds: '2' })).toBe(true);
    expect(isCircuit(WorkoutFormat.ForTime, { rounds: '3' })).toBe(false);
  });

  it('sends rest between rounds only from 2 rounds, and never an empty optional number', () => {
    const base = { ...fieldsForFormat(WorkoutFormat.ForTime), timeCap: '' };
    expect(buildWodConfig(WorkoutFormat.ForTime, { ...base, rounds: '1', restBetweenRounds: '30' }, null)).toEqual({ totalRounds: 1 });
    expect(buildWodConfig(WorkoutFormat.ForTime, { ...base, rounds: '3', restBetweenRounds: '30' }, null)).toEqual({
      totalRounds: 3,
      restBetweenRoundsSeconds: 30,
    });
    expect(buildWodConfig(WorkoutFormat.ForTime, { ...base, rounds: '3', restBetweenRounds: '' }, null)).toEqual({ totalRounds: 3 });
    expect(buildWodConfig(WorkoutFormat.ForTime, base, null)).toBeUndefined();
  });

  it('does not fill an empty For time cap with the default of 20 minutes when it is read back', () => {
    expect(fieldsFromConfig(WorkoutFormat.ForTime, undefined).timeCap).toBe('');
    expect(fieldsFromConfig(WorkoutFormat.ForTime, { timeCapSeconds: 480 }).timeCap).toBe('8');
    // A freshly picked For time still starts at 20 minutes.
    expect(fieldsForFormat(WorkoutFormat.ForTime).timeCap).toBe('20');
  });
});

describe('setup validation', () => {
  const issues = (format: WorkoutFormat, patch: Partial<ReturnType<typeof fieldsForFormat>> = {}, betweenExercises = '') =>
    setupIssues(format, { ...fieldsForFormat(format), ...patch }, betweenExercises).map((issue) => `${issue.field}:${issue.kind}`);

  it('requires an AMRAP time cap but not a For time or Sets & reps one', () => {
    expect(issues(WorkoutFormat.AMRAP, { timeCap: '' })).toEqual(['timeCap:invalid']);
    expect(issues(WorkoutFormat.ForTime, { timeCap: '' })).toEqual([]);
    expect(issues(WorkoutFormat.Standard)).toEqual([]);
    expect(issues(WorkoutFormat.ForTime, { timeCap: '0' })).toEqual(['timeCap:timeCap']);
  });

  it('keeps rounds between 1 and 50', () => {
    expect(issues(WorkoutFormat.Standard, { rounds: '0' })).toEqual(['rounds:rounds']);
    expect(issues(WorkoutFormat.Standard, { rounds: '51' })).toEqual(['rounds:rounds']);
    expect(issues(WorkoutFormat.ForTime, { rounds: '50' })).toEqual([]);
  });

  it('checks the rest between rounds only while it applies, and rests within 0 to 600 s', () => {
    expect(issues(WorkoutFormat.ForTime, { rounds: '1', restBetweenRounds: 'x' })).toEqual([]);
    expect(issues(WorkoutFormat.ForTime, { rounds: '2', restBetweenRounds: '601' })).toEqual(['restBetweenRounds:rest']);
    expect(issues(WorkoutFormat.Standard, {}, '601')).toEqual(['restBetweenExercises:rest']);
  });
});

describe('chip text', () => {
  const chip = (format: WorkoutFormat, formatConfig?: Parameters<typeof formatSummary>[0]['formatConfig']) =>
    formatSummary({ format, formatConfig }, t);

  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('shows the short form with rounds and cap', () => {
    expect(chip(WorkoutFormat.ForTime, { totalRounds: 3, timeCapSeconds: 480 })).toBe('For time · 3 rounds · cap 8 min');
    expect(chip(WorkoutFormat.Standard, { totalRounds: 4 })).toBe('Sets & reps · 4 rounds');
  });

  it('leaves out one round and a missing cap, and keeps the earlier forms', () => {
    expect(chip(WorkoutFormat.ForTime, { totalRounds: 1, timeCapSeconds: 1200 })).toBe('For time · cap 20 min');
    expect(chip(WorkoutFormat.ForTime)).toBe('For time');
    expect(chip(WorkoutFormat.Standard)).toBe('Sets & reps');
    expect(chip(WorkoutFormat.AMRAP, { timeCapSeconds: 720 })).toBe('AMRAP · 12 min');
    expect(chip(WorkoutFormat.EMOM, { intervalSeconds: 60, totalRounds: 10 })).toBe('EMOM · 10 min');
  });
});

describe('workoutMeta', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('counts a circuit as sets x rounds, like the editor Info tab', () => {
    const circuit = { exerciseCount: 3, totalSetCount: 3, format: WorkoutFormat.Standard, formatConfig: { totalRounds: 3 } };
    expect(workoutMeta(circuit, t)).toBe('3 exercises · 9 sets');
  });

  it('leaves a one-round Standard workout on the server sum', () => {
    expect(workoutMeta({ exerciseCount: 3, totalSetCount: 8, formatConfig: { totalRounds: 1 } }, t)).toBe('3 exercises · 8 sets');
  });

  it('names the rounds of For time, EMOM and Tabata instead of a set count', () => {
    const forTime = { exerciseCount: 5, totalSetCount: 5, format: WorkoutFormat.ForTime, formatConfig: { totalRounds: 3, timeCapSeconds: 480 } };
    expect(workoutMeta(forTime, t)).toBe('5 exercises · 3 rounds');
    expect(workoutMeta({ exerciseCount: 4, totalSetCount: 4, format: WorkoutFormat.EMOM, formatConfig: { totalRounds: 10 } }, t)).toBe(
      '4 exercises · 10 rounds',
    );
    expect(workoutMeta({ exerciseCount: 2, totalSetCount: 2, format: WorkoutFormat.Tabata, formatConfig: { totalRounds: 1 } }, t)).toBe(
      '2 exercises · 1 round',
    );
  });

  it('shows only the exercises for one-round For time and for AMRAP', () => {
    expect(workoutMeta({ exerciseCount: 5, totalSetCount: 5, format: WorkoutFormat.ForTime, formatConfig: { totalRounds: 1 } }, t)).toBe(
      '5 exercises',
    );
    expect(workoutMeta({ exerciseCount: 5, totalSetCount: 5, format: WorkoutFormat.ForTime }, t)).toBe('5 exercises');
    expect(workoutMeta({ exerciseCount: 6, totalSetCount: 6, format: WorkoutFormat.AMRAP, formatConfig: { timeCapSeconds: 720 } }, t)).toBe(
      '6 exercises',
    );
  });

  it('uses the Czech round plurals', async () => {
    await i18n.changeLanguage('cs');
    const forTime = (rounds: number) => ({ exerciseCount: 5, format: WorkoutFormat.ForTime, formatConfig: { totalRounds: rounds } });
    expect(workoutMeta(forTime(3), t)).toBe('5 cviků · 3 kola');
    expect(workoutMeta(forTime(5), t)).toBe('5 cviků · 5 kol');
    await i18n.changeLanguage('en');
  });
});
