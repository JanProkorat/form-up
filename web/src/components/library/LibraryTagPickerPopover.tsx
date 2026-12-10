import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFoodTags } from '@/hooks/useIngredientsQueries';
import TagMultiSelect, { type TagSelectOption } from '@/components/tags/TagMultiSelect';
import FoodTagCreateDialog from '@/components/tags/FoodTagCreateDialog';
import type { FoodTagDto } from '@/api/food-types';

interface Props {
  /** The caller's tags currently assigned to the item being edited. */
  assignedTags: FoodTagDto[];
  /** Called with the full desired tag set; the parent owns the replace-assignments call. */
  onReplace: (tagIds: string[]) => void;
  /** True while the parent's replace call is in flight. */
  isReplacing: boolean;
  /** Id for the trigger, so a `<Label htmlFor>` can point at it. */
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
}

/**
 * Per-item tag assignment shared by the Ingredients, Recipes, Exercises and
 * Workouts editors (the caller's tag list is one list for all of them): a full-width select showing the
 * assigned tags, a checkbox list, and a "Create tag" entry that opens the full
 * tag dialog and assigns the new tag once created. Always sends the *full*
 * desired tag set so a stale double-click can't partially apply.
 */
export default function LibraryTagPickerPopover({
  assignedTags,
  onReplace,
  isReplacing,
  id,
  invalid,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const [createOpen, setCreateOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tagsQuery = useFoodTags();
  const toOption = (tag: FoodTagDto): TagSelectOption[] =>
    tag.tagId ? [{ id: tag.tagId, name: tag.name ?? '', colorHex: tag.colorHex }] : [];
  const loaded = (tagsQuery.data ?? []).flatMap(toOption);
  // A just-created tag can be assigned before the tag list refetches; keep its chip visible meanwhile.
  const options = [...loaded, ...assignedTags.flatMap(toOption).filter((tag) => !loaded.some((item) => item.id === tag.id))];
  const assignedIds = assignedTags.map((tag) => tag.tagId).filter((id): id is string => Boolean(id));

  function handleCloseAutoFocus(event: Event) {
    event.preventDefault();
    triggerRef.current?.focus();
  }

  return (
    <>
      <TagMultiSelect
        id={id}
        invalid={invalid}
        disabled={disabled}
        triggerRef={triggerRef}
        tags={options}
        selectedIds={assignedIds}
        onChange={onReplace}
        onCreateClick={() => setCreateOpen(true)}
        variant="colored"
        triggerLabel={t('library.tags.open')}
        placeholder={t('library.tags.placeholder')}
        emptyLabel={t('library.tags.empty')}
        createLabel={t('library.tags.createTag')}
        isLoading={tagsQuery.isPending}
        loadingLabel={t('common.loading')}
        // Disabled mid-write: a second tick before the first replace call returns would
        // compute its set from stale `assignedTags` data.
        itemsDisabled={isReplacing}
      />
      <FoodTagCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(tag) => {
          if (tag.tagId) {
            onReplace([...assignedIds, tag.tagId]);
          }
        }}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
    </>
  );
}
