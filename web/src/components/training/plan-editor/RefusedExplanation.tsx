import { useTranslation } from 'react-i18next';
import { Undo2 } from 'lucide-react';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import { restoreConflict, type LockConflict, type LockReason, type TrainingLockModel } from '@/components/training/plan-editor/trainingLocks';
import { Button } from '@/components/ui/button';

/** One thing a save cannot take, placed in the document being edited. */
export interface RefusedItem {
  key: string;
  /** The session whose tile carries the mark, when the document still holds it. */
  tile: string | undefined;
  /** The day to outline: where the server holds the item, when that is not where the document has it. */
  day: { weekNumber: number; dayOfWeek: number } | undefined;
  name: string;
  reason: LockReason;
  /** Undefined while the plan is being refetched. */
  conflict: LockConflict | undefined;
  /** The server never held it, so restoring removes it. */
  isNew: boolean;
  /** A save was refused over it; otherwise the lock arrived while editing. */
  refusedOnSave: boolean;
}

interface Props {
  item: RefusedItem;
  doc: ClientPlanDoc;
  model: TrainingLockModel;
  clientFirstName: string;
  onRestore: (restored: ClientPlanDoc) => void;
}

/** The reason and the way back for one item. */
export default function RefusedExplanation({ item, doc, model, clientFirstName, onRestore }: Props) {
  const { t } = useTranslation();
  const restored = item.conflict && restoreConflict(model, doc, item.conflict);
  const gone = item.conflict !== undefined && restored === undefined;
  const reason = item.reason === 'Closed' ? 'DayPassed' : item.reason;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body text-foreground">
        {t(`clientTrainingEditor.refused.${item.refusedOnSave ? '' : 'live.'}${item.tile ? 'session' : 'day'}.${reason}`, { name: clientFirstName })}
      </p>
      {gone ? (
        <p className="text-meta text-muted-foreground">{t('clientTrainingEditor.refused.weekGone')}</p>
      ) : (
        <Button type="button" size="sm" className="w-fit" disabled={!restored} onClick={() => restored && onRestore(restored)}>
          <Undo2 className="size-4" aria-hidden="true" />
          {t(item.isNew ? 'clientTrainingEditor.refused.remove' : 'clientTrainingEditor.refused.restore', { name: clientFirstName })}
        </Button>
      )}
    </div>
  );
}
