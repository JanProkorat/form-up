import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { SessionAttentionReason } from '@/api/generated';
import SessionAttentionBanner from '@/components/training/sessions/editor/SessionAttentionBanner';
import { renderWithProviders } from '@/test/render';

const AT = '2026-12-07T10:00:00Z';

function renderBanner(notes: Parameters<typeof SessionAttentionBanner>[0]['notes']) {
  return renderWithProviders(<SessionAttentionBanner notes={notes} dismissing={false} onDismiss={vi.fn()} />);
}

describe('SessionAttentionBanner made-private lines', () => {
  it('names the exercise when a copy of an exercise made the session private', () => {
    renderBanner([{ reason: SessionAttentionReason.MadePrivate, exerciseName: 'Back squat', createdAt: AT }]);
    expect(screen.getByText(/holds a copy of "Back squat"/)).toBeInTheDocument();
  });

  it('names the workout, not an exercise copy, when a workout it uses was made private', () => {
    renderBanner([{ reason: SessionAttentionReason.MadePrivate, workoutName: 'Conditioning', createdAt: AT }]);
    expect(screen.getByText(/uses the workout "Conditioning", which is no longer public/)).toBeInTheDocument();
    expect(screen.queryByText(/holds a copy/)).not.toBeInTheDocument();
  });
});

describe('SessionAttentionBanner workout-removed line', () => {
  it('names the workout that was removed from the session', () => {
    renderBanner([{ reason: SessionAttentionReason.WorkoutRemoved, workoutName: 'Conditioning', createdAt: AT }]);
    expect(
      screen.getByText('The workout "Conditioning" is no longer available to you, so it was removed from this session.'),
    ).toBeInTheDocument();
  });
});
