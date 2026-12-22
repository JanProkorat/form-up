import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Why a draft week cannot be published. */
export type PublishBlocker = 'noStartDate' | 'passed' | 'noSessions';

interface Props {
  weekNumber: number;
  blocker: PublishBlocker | undefined;
  /** The client is outside the coach's plan: pressing explains instead of publishing. */
  locked: boolean;
  busy: boolean;
  onPublish: () => void;
}

/** "Publish" under a draft week's figures, with the reason when it is off. */
export default function WeekPublishButton({ weekNumber, blocker, locked, busy, onPublish }: Props) {
  const { t } = useTranslation();
  const reasonId = useId();
  return (
    <span className="mt-1.5 flex flex-col items-start gap-0.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-6 gap-1 px-1.5"
        aria-label={t('clientTrainingEditor.publish.week', { week: weekNumber })}
        aria-describedby={blocker ? reasonId : undefined}
        disabled={busy || Boolean(blocker)}
        onClick={onPublish}
      >
        {locked ? <Lock className="size-3.5" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
        {t('clientTrainingEditor.publish.button')}
      </Button>
      {blocker && (
        <span id={reasonId} className="text-meta text-muted-foreground">
          {t(`clientTrainingEditor.publish.blocked.${blocker}`)}
        </span>
      )}
    </span>
  );
}
