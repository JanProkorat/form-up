import SaveAsTemplateDialog from '@/components/client-detail/plan-tab/SaveAsTemplateDialog';
import { LibraryVisibility } from '@/api/generated';
import { createTrainingTemplateFromPlan } from '@/api/training-plan-templates';

interface Props {
  clientId: string;
  /** The plan being saved; the dialog is closed while this is undefined. */
  plan?: { planId: string; name: string };
  onClose: () => void;
}

/** Saves a finished training plan as a private training template. */
export default function SaveTrainingAsTemplateDialog({ clientId, plan, onClose }: Props) {
  return (
    <SaveAsTemplateDialog
      clientId={clientId}
      plan={plan}
      onClose={onClose}
      copyKey="clientDetail.training.saveTemplate"
      templatesQueryKey={['training-templates']}
      notFoundKey="clientDetail.training.saveTemplate.planGone"
      saveTemplate={(planId, name) =>
        createTrainingTemplateFromPlan({ planId, name, visibility: LibraryVisibility.Private })
      }
    />
  );
}
