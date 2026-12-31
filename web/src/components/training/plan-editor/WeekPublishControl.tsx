import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Lock, Undo2 } from 'lucide-react';
import { PUBLISHED_CHIP, WeekStateLabel } from '@/components/training/plan-editor/PlanMarks';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** Why a draft week cannot be published. */
export type PublishBlocker = 'noStartDate' | 'passed' | 'noSessions';

interface Props {
  weekNumber: number;
  published: boolean;
  /** Takes a published week back to draft; left out when that is not possible. */
  onUnpublish?: () => void;
  /** Publishes a draft week; left out in a closed plan. */
  onPublish?: () => void;
  blocker?: PublishBlocker;
  /** The client is outside the coach's plan: pressing explains instead of publishing. */
  locked: boolean;
  busy: boolean;
}

/** A week's state at the end of its header line: the "Published" chip, "Publish", or why a draft cannot go out yet. */
export default function WeekPublishControl({ weekNumber, published, onUnpublish, onPublish, blocker, locked, busy }: Props) {
  const { t } = useTranslation();
  if (published) {
    const label = t('clientTrainingEditor.week.published');
    if (!onUnpublish) {
      return <WeekStateLabel published label={label} />;
    }
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={busy}
            aria-label={t('clientTrainingEditor.week.publishedMenu', { week: weekNumber })}
            className={cn(PUBLISHED_CHIP, 'shrink-0 cursor-pointer outline-none hover:ring-1 hover:ring-success focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50')}
          >
            {label}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onUnpublish}>
            <Undo2 aria-hidden="true" />
            {t('clientPlanEditor.unpublish.confirm')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  if (!onPublish || blocker) {
    const label = blocker ? t(`clientTrainingEditor.week.draftBlocked.${blocker}`) : t('clientTrainingEditor.week.draft');
    return <WeekStateLabel published={false} label={label} />;
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 shrink-0 gap-1 px-2.5"
      aria-label={t('clientTrainingEditor.publish.week', { week: weekNumber })}
      disabled={busy}
      onClick={onPublish}
    >
      {locked ? <Lock className="size-3.5" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
      {t('clientTrainingEditor.publish.button')}
    </Button>
  );
}
