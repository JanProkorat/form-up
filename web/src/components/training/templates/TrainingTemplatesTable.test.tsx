import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TrainingTemplateGoal, type TrainingPlanTemplateSummaryDto } from '@/api/generated';
import TrainingTemplatesTable from '@/components/training/templates/TrainingTemplatesTable';
import { renderWithProviders } from '@/test/render';

function renderTable(template: TrainingPlanTemplateSummaryDto) {
  return renderWithProviders(<TrainingTemplatesTable templates={[template]} onCopy={vi.fn()} onDelete={vi.fn()} />);
}

describe('TrainingTemplatesTable', () => {
  it('shows the goal and days per week as neutral chips without a goal dot', () => {
    renderTable({
      templateId: 't-1',
      name: 'Base block',
      goal: TrainingTemplateGoal.GainMuscle,
      daysPerWeek: 4,
      weekCount: 6,
      isOwnedByCurrentUser: true,
    });
    const goal = screen.getByText('Gain muscle');
    expect(goal.parentElement).toHaveClass('bg-tag-chip');
    expect(goal.parentElement?.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByText('4 days').parentElement).toHaveClass('bg-tag-chip');
  });

  it('keeps the dashed Set goal button for an owned template without a goal', () => {
    renderTable({ templateId: 't-2', name: 'Empty goal', weekCount: 4, isOwnedByCurrentUser: true });
    expect(screen.getByRole('button', { name: '+ Set goal' })).toBeInTheDocument();
  });
});
