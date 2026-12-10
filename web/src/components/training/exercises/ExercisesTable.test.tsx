import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ExerciseCategory,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
  type ExerciseSummary,
} from '@/api/generated';
import { FoodSortDirection } from '@/api/food-types';
import ExercisesTable from '@/components/training/exercises/ExercisesTable';
import { renderWithProviders } from '@/test/render';

const YOUTUBE_ID = 'dQw4w9WgXcQ';

function exercise(overrides: Partial<ExerciseSummary>): ExerciseSummary {
  return {
    exerciseId: 'ex-1',
    name: 'Bench press',
    mainMuscles: [],
    alsoWorkedMuscles: [],
    equipment: [],
    visibility: ExerciseVisibility.System,
    tags: [],
    ...overrides,
  };
}

function renderTable(exercises: ExerciseSummary[]) {
  return renderWithProviders(
    <ExercisesTable
      exercises={exercises}
      isPending={false}
      isError={false}
      onRetry={vi.fn()}
      hasActiveFilter={false}
      onClearFilters={vi.fn()}
      onRowClick={vi.fn()}
      sortBy={null}
      sortDir={FoodSortDirection.Ascending}
      onSortChange={vi.fn()}
    />,
  );
}

function tileImage(): HTMLImageElement | null {
  return screen.getByRole('row', { name: /Bench press/ }).querySelector('img');
}

describe('ExercisesTable', () => {
  it('prefers the cover picture over a YouTube thumbnail', () => {
    renderTable([exercise({ thumbnailUrl: 'https://cdn.test/cover.jpg', videoUrl: `https://youtu.be/${YOUTUBE_ID}` })]);
    expect(tileImage()).toHaveAttribute('src', 'https://cdn.test/cover.jpg');
  });

  it('falls back to the YouTube thumbnail, without a referrer and lazily', () => {
    renderTable([exercise({ videoUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}` })]);
    const image = tileImage();
    expect(image).toHaveAttribute('src', `https://img.youtube.com/vi/${YOUTUBE_ID}/hqdefault.jpg`);
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('alt', '');
  });

  it('keeps the placeholder for an uploaded video or no media', () => {
    renderTable([exercise({ videoUrl: 'https://files.test/clip.mp4' })]);
    expect(tileImage()).toBeNull();
    expect(screen.getByText('Video')).toBeInTheDocument();
  });

  it('shows no placeholder image and no video label when there is no media', () => {
    renderTable([exercise({})]);
    expect(tileImage()).toBeNull();
    expect(screen.queryByText('Video')).not.toBeInTheDocument();
  });

  it('renders main muscles filled, also-worked outlined, and one chip per equipment item', () => {
    renderTable([
      exercise({
        mainMuscles: [MuscleGroup.Chest],
        alsoWorkedMuscles: [MuscleGroup.Triceps],
        equipment: [ExerciseEquipment.Barbell, ExerciseEquipment.Dumbbells],
        category: ExerciseCategory.Strength,
      }),
    ]);
    const row = screen.getByRole('row', { name: /Bench press/ });
    expect(within(row).getByText('Chest').parentElement).toHaveClass('bg-tag-chip');
    expect(within(row).getByText('Triceps').parentElement).toHaveClass('border-line');
    expect(within(row).getByText('Triceps').parentElement).not.toHaveClass('bg-tag-chip');
    expect(within(row).getByText('Barbell')).toBeInTheDocument();
    expect(within(row).getByText('Dumbbells')).toBeInTheDocument();
    expect(within(row).getByText('Strength').parentElement).toHaveClass('bg-tag-chip');
  });
});
