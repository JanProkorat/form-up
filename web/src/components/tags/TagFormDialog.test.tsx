import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import TagFormDialog, { type TagFormDialogLabels } from '@/components/tags/TagFormDialog';
import { renderWithProviders } from '@/test/render';

const LABELS: TagFormDialogLabels = {
  title: 'Create a tag',
  description: 'Describe it.',
  nameLabel: 'Name',
  namePlaceholder: 'Enter name',
  colorLabel: 'Color',
  descriptionLabel: 'Description',
  descriptionPlaceholder: 'Enter description',
  previewLabel: 'Preview',
  previewSampleName: 'Sample',
  submitLabel: 'Create',
  savingLabel: 'Saving',
  cancelLabel: 'Cancel',
  nameRequiredError: 'Name is required.',
  colorInvalidError: 'Bad colour.',
  colorPresetLabels: {
    red: 'Red',
    orange: 'Orange',
    yellow: 'Yellow',
    green: 'Green',
    blue: 'Blue',
    purple: 'Purple',
    pink: 'Pink',
    grey: 'Grey',
  },
};

describe('TagFormDialog', () => {
  it('shows colour, description and preview', () => {
    renderWithProviders(
      <TagFormDialog open onOpenChange={vi.fn()} mode="create" isPending={false} onSubmit={vi.fn()} labels={LABELS} />,
    );
    expect(screen.getByRole('textbox', { name: 'Description' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Red' })).toBeInTheDocument();
    expect(screen.getByText('Preview')).toBeInTheDocument();
  });

  it('keeps a submit inside the dialog from reaching a form it is rendered in', async () => {
    const onOuterSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onSubmit = vi.fn();
    const { user } = renderWithProviders(
      <form onSubmit={onOuterSubmit}>
        <TagFormDialog open onOpenChange={vi.fn()} mode="create" isPending={false} onSubmit={onSubmit} labels={LABELS} />
      </form>,
    );

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Rehab');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onOuterSubmit).not.toHaveBeenCalled();
  });
});
