import PlanSaveAsTemplateDialog from '@/components/client-detail/plan-tab/SaveAsTemplateDialog';
import { createPlanTemplateFromPlan, LibraryVisibility } from '@/api/nutrition-plan-templates';

interface Props {
  clientId: string;
  /** The plan being saved; the dialog is closed while this is undefined. */
  plan?: { planId: string; name: string };
  onClose: () => void;
}

/** Saves a finished meal plan as a private meal plan template. */
export default function SaveAsTemplateDialog({ clientId, plan, onClose }: Props) {
  return (
    <PlanSaveAsTemplateDialog
      clientId={clientId}
      plan={plan}
      onClose={onClose}
      copyKey="clientDetail.nutrition.saveTemplate"
      templatesQueryKey={['plan-templates']}
      saveTemplate={(planId, name) =>
        createPlanTemplateFromPlan({ planId, name, visibility: LibraryVisibility.Private })
      }
    />
  );
}
