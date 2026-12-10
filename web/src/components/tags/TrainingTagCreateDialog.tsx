import { useTranslation } from 'react-i18next';
import TagFormDialog from '@/components/tags/TagFormDialog';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  /** Receives the trimmed name; the parent owns the request and what a duplicate does. */
  onSubmit: (name: string) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/** Name-only "create tag" dialog for training tags (they have no colour or description). Display only. */
export default function TrainingTagCreateDialog({ open, onOpenChange, isPending, onSubmit, onCloseAutoFocus }: Props) {
  const { t } = useTranslation();
  return (
    <TagFormDialog
      open={open}
      onOpenChange={onOpenChange}
      mode="create"
      fields="name"
      isPending={isPending}
      onSubmit={(values) => onSubmit(values.name.trim())}
      onCloseAutoFocus={onCloseAutoFocus}
      labels={{
        title: t('trainingTags.create.title'),
        description: t('trainingTags.create.description'),
        nameLabel: t('trainingTags.create.nameLabel'),
        namePlaceholder: t('trainingTags.create.namePlaceholder'),
        submitLabel: t('trainingTags.create.submit'),
        savingLabel: t('common.saving'),
        cancelLabel: t('common.cancel'),
        nameRequiredError: t('trainingTags.create.nameRequired'),
      }}
    />
  );
}
