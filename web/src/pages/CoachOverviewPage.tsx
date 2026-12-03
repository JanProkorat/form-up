import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AddClientDrawer from '@/components/clients/AddClientDrawer';
import ClientActivityCard from '@/components/coach-overview/ClientActivityCard';
import ClientsAtGlance from '@/components/coach-overview/ClientsAtGlance';
import NeedsYouCard from '@/components/coach-overview/NeedsYouCard';
import QuickActionsCard from '@/components/coach-overview/QuickActionsCard';
import SetupChecklistCard from '@/components/coach-overview/SetupChecklistCard';
import { useCoachOverview } from '@/hooks/useCoachOverviewQueries';
import { useAuthStore } from '@/stores/auth';

function greetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

/** Coach home: what needs the coach today, client counts, shortcuts, client activity and the setup checklist. */
export default function CoachOverviewPage() {
  const { t } = useTranslation();
  const firstName = useAuthStore((state) => state.user?.firstName ?? '');
  const overviewQuery = useCoachOverview();
  const [inviteOpen, setInviteOpen] = useState(false);

  // Shares the checklist's query. Only a loaded answer can say the coach has never had a client.
  const isNewCoach = overviewQuery.data?.checklist?.hasAnyClient === false;
  const subtitle = isNewCoach
    ? t('coachOverview.welcome', { name: firstName })
    : t(`coachOverview.greeting.${greetingKey(new Date().getHours())}`, { name: firstName });

  return (
    <div className="flex flex-col gap-5.5 pb-10">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-semibold text-ink">{t('coachOverview.title')}</h1>
        <p className="text-copy text-muted-foreground">{subtitle}</p>
      </div>

      <SetupChecklistCard onInvite={() => setInviteOpen(true)} />
      <ClientsAtGlance />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <NeedsYouCard />
        <div className="flex flex-col gap-4">
          <QuickActionsCard onInvite={() => setInviteOpen(true)} />
          <ClientActivityCard />
        </div>
      </div>

      <AddClientDrawer open={inviteOpen} onOpenChange={setInviteOpen} />
    </div>
  );
}
