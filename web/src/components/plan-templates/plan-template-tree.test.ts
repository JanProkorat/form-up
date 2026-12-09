import { describe, expect, it } from 'vitest';
import { TRAINING_GOAL_ORDER, TRAINING_GOAL_STYLES } from './plan-template-tree';

describe('TRAINING_GOAL_STYLES', () => {
  it('gives every training goal its own dot colour', () => {
    const classes = TRAINING_GOAL_ORDER.map((goal) => TRAINING_GOAL_STYLES[goal].dotClass);
    expect(new Set(classes).size).toBe(TRAINING_GOAL_ORDER.length);
  });
});
