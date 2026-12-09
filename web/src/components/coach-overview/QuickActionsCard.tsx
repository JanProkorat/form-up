import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, FileText, MessageSquare, Plus } from 'lucide-react';
import { PANEL } from '@/components/coach-overview/CardState';
import CreateFormDialog from '@/components/forms/CreateFormDialog';
import NewPlanTemplateSheet from '@/components/plan-templates/NewPlanTemplateSheet';
import NewTrainingTemplateDrawer from '@/components/training/templates/NewTrainingTemplateDrawer';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useActiveRoles } from '@/hooks/useActiveRoles';
import { useSubscription } from '@/hooks/useSubscriptionQueries';

interface Props {
  /** Opens the invite drawer, which the page owns so the setup checklist can open it too. */
  onInvite: () => void;
}

/**
 * Invite a client, start a plan template, create a form and open the inbox. "New plan" opens the nutrition plan
 * template sheet for a nutritionist, the training template drawer for a trainer, and offers both to a coach with both roles.
 */
export default function QuickActionsCard({ onInvite }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hasRole } = useActiveRoles();
  const { isEntitled } = useSubscription();
  const [planOpen, setPlanOpen] = useState(false);
  const [trainingPlanOpen, setTrainingPlanOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const canStartPlan = hasRole('Nutritionist');
  const canStartTrainingPlan = hasRole('Trainer');
  // Same rule as the Forms page: an unknown or failed plan lookup never hides the button.
  const canCreateForm = isEntitled('canSendQuestionnaires');

  return (
    <section aria-labelledby="overview-quick-actions" className={`flex flex-col gap-3.5 p-4.5 ${PANEL}`}>
      <h2 id="overview-quick-actions" className="font-display text-card-title font-semibold text-ink">
        {t('coachOverview.quick.title')}
      </h2>

      <div className="flex flex-col gap-2.5">
        <Button type="button" size="lg" className="gap-1.75 font-semibold" onClick={onInvite}>
          <Plus aria-hidden="true" />
          {t('coachOverview.quick.inviteClient')}
        </Button>
        {canStartPlan && canStartTrainingPlan && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="lg" className="justify-start gap-2.5 font-semibold">
                <CalendarDays aria-hidden="true" />
                {t('coachOverview.quick.newPlan')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => setPlanOpen(true)}>{t('trainingTemplates.quick.nutritionPlan')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTrainingPlanOpen(true)}>
                {t('trainingTemplates.quick.trainingPlan')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {canStartPlan !== canStartTrainingPlan && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="justify-start gap-2.5 font-semibold"
            onClick={() => (canStartPlan ? setPlanOpen(true) : setTrainingPlanOpen(true))}
          >
            <CalendarDays aria-hidden="true" />
            {t('coachOverview.quick.newPlan')}
          </Button>
        )}
        {canCreateForm && (
          <Button type="button" variant="outline" size="lg" className="justify-start gap-2.5 font-semibold" onClick={() => setFormOpen(true)}>
            <FileText aria-hidden="true" />
            {t('coachOverview.quick.newForm')}
          </Button>
        )}
        <Button type="button" variant="outline" size="lg" className="justify-start gap-2.5 font-semibold" onClick={() => navigate('/inbox')}>
          <MessageSquare aria-hidden="true" />
          {t('coachOverview.quick.openInbox')}
        </Button>
      </div>

      {canStartPlan && <NewPlanTemplateSheet open={planOpen} onOpenChange={setPlanOpen} />}
      {canStartTrainingPlan && (
        <NewTrainingTemplateDrawer
          open={trainingPlanOpen}
          onClose={() => setTrainingPlanOpen(false)}
          onCreated={(templateId) => navigate(`/training-templates/${templateId}`)}
        />
      )}
      {canCreateForm && <CreateFormDialog open={formOpen} onOpenChange={setFormOpen} />}
    </section>
  );
}
