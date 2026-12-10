import { useTranslation } from 'react-i18next';
import TagFormDialog, { type TagFormValues } from '@/components/tags/TagFormDialog';
import { useCreateFoodTag } from '@/hooks/useIngredientsQueries';
import type { FoodTagDto } from '@/api/food-types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the created tag once the request succeeded; the dialog closes itself right after. */
  onCreated: (tag: FoodTagDto) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/** Full "create tag" dialog (name, colour, description) for the coach's food tags; owns the create request. */
export default function FoodTagCreateDialog({ open, onOpenChange, onCreated, onCloseAutoFocus }: Props) {
  const { t } = useTranslation();
  const createMutation = useCreateFoodTag();

  function handleSubmit(values: TagFormValues) {
    createMutation.mutate(
      { name: values.name, colorHex: values.colorHex, description: values.description || undefined },
      {
        onSuccess: (tag) => {
          onOpenChange(false);
          onCreated(tag);
        },
      },
    );
  }

  return (
    <TagFormDialog
      open={open}
      onOpenChange={onOpenChange}
      mode="create"
      isPending={createMutation.isPending}
      onSubmit={handleSubmit}
      onCloseAutoFocus={onCloseAutoFocus}
      labels={{
        title: t('library.tags.createTitle'),
        description: t('library.tags.createDescription'),
        nameLabel: t('library.tags.nameLabel'),
        namePlaceholder: t('library.tags.namePlaceholder'),
        colorLabel: t('library.tags.colorLabel'),
        descriptionLabel: t('library.tags.descriptionLabel'),
        descriptionPlaceholder: t('library.tags.descriptionPlaceholder'),
        previewLabel: t('library.tags.previewLabel'),
        previewSampleName: t('library.tags.previewSampleName'),
        submitLabel: t('library.tags.createSubmit'),
        savingLabel: t('common.saving'),
        cancelLabel: t('common.cancel'),
        nameRequiredError: t('library.tags.validation.nameRequired'),
        colorInvalidError: t('library.tags.validation.colorInvalid'),
        colorPresetLabels: {
          red: t('library.tags.colors.red'),
          orange: t('library.tags.colors.orange'),
          yellow: t('library.tags.colors.yellow'),
          green: t('library.tags.colors.green'),
          blue: t('library.tags.colors.blue'),
          purple: t('library.tags.colors.purple'),
          pink: t('library.tags.colors.pink'),
          grey: t('library.tags.colors.grey'),
        },
      }}
    />
  );
}
