import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { TrainingTagDto } from '@/api/generated';
import FilterDropdown from '@/components/library/FilterDropdown';
import TrainingTagCreateDialog from '@/components/tags/TrainingTagCreateDialog';
import { Button } from '@/components/ui/button';
import { useCreateTrainingTag } from '@/hooks/useTrainingTagsQueries';
import { showApiError } from '@/lib/api-errors';

interface Props {
  tags: TrainingTagDto[];
  isPending?: boolean;
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  /** Most tags that can be selected at once; the rest are disabled. */
  max: number;
}

/**
 * The Tags filter of the Exercises and Workouts pages: a multi-select over the caller's training tags plus a
 * "Create tag" action. Creating reopens the popover and does not select the new tag (it has no exercises yet, so
 * selecting it would empty the list). The tags come in as props; the create request lives here, shared by both bars.
 */
export default function TrainingTagFilter({ tags, isPending = false, selectedTagIds, onChange, max }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const createMutation = useCreateTrainingTag();

  function handleCreateClick() {
    setOpen(false);
    setCreateOpen(true);
  }

  // Returns focus to the trigger once the dialog closes.
  function handleCloseAutoFocus(event: Event) {
    event.preventDefault();
    triggerRef.current?.focus();
  }

  function handleSubmit(name: string) {
    createMutation.mutate(name, {
      onSuccess: () => {
        setCreateOpen(false);
        setOpen(true);
      },
      onError: (error) => {
        // A duplicate name (409) reads as its own message; either way the filter is left as it was.
        showApiError(error, 'trainingTags.create.failed');
        setCreateOpen(false);
        setOpen(true);
      },
    });
  }

  return (
    <>
      <FilterDropdown
        tone="training"
        label={t('exercisesPage.filters.tags')}
        options={tags.flatMap((tag) => (tag.id ? [{ value: tag.id, label: tag.name ?? '' }] : []))}
        selected={selectedTagIds}
        onChange={onChange}
        isPending={isPending}
        emptyLabel={t('exercisesPage.filters.noTags')}
        max={max}
        maxLabel={t('exercisesPage.filters.tagsLimit', { max })}
        open={open}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        footer={
          <Button type="button" variant="outline" size="sm" onClick={handleCreateClick}>
            <Plus className="size-3.5" aria-hidden="true" />
            {t('library.tags.createTag')}
          </Button>
        }
      />
      <TrainingTagCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        isPending={createMutation.isPending}
        onSubmit={handleSubmit}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
    </>
  );
}
