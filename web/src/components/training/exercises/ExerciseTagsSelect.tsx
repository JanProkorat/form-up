import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TrainingTagDto } from '@/api/generated';
import TagMultiSelect, { type TagSelectOption } from '@/components/tags/TagMultiSelect';
import TrainingTagCreateDialog from '@/components/tags/TrainingTagCreateDialog';

interface Props {
  id?: string;
  /** The caller's tags. */
  tags: TrainingTagDto[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Creates a tag from the typed name. The parent owns the request and what happens on a duplicate name. */
  onCreate: (name: string) => Promise<void>;
  isCreating: boolean;
  invalid?: boolean;
  disabled?: boolean;
}

/** The coach's own tags on an exercise: a multi-select whose "Create tag" entry opens a name dialog. */
export default function ExerciseTagsSelect({
  id,
  tags,
  selectedIds,
  onChange,
  onCreate,
  isCreating,
  invalid = false,
  disabled = false,
}: Props) {
  const { t } = useTranslation();
  const [createOpen, setCreateOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const options: TagSelectOption[] = tags.flatMap((tag) => (tag.id ? [{ id: tag.id, name: tag.name ?? '' }] : []));

  async function handleSubmit(name: string) {
    if (isCreating) {
      return;
    }
    await onCreate(name);
    setCreateOpen(false);
  }

  function handleCloseAutoFocus(event: Event) {
    event.preventDefault();
    triggerRef.current?.focus();
  }

  return (
    <>
      <TagMultiSelect
        id={id}
        triggerRef={triggerRef}
        tags={options}
        selectedIds={selectedIds}
        onChange={onChange}
        onCreateClick={() => setCreateOpen(true)}
        variant="neutral"
        triggerLabel={t('exercisesPage.drawer.tags.label')}
        placeholder={t('exercisesPage.drawer.tags.placeholder')}
        emptyLabel={t('exercisesPage.drawer.tags.empty')}
        createLabel={t('exercisesPage.drawer.tags.create')}
        invalid={invalid}
        disabled={disabled}
      />
      <TrainingTagCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        isPending={isCreating}
        onSubmit={(name) => void handleSubmit(name)}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
    </>
  );
}
