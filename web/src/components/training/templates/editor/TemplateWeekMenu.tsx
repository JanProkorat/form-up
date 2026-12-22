import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownToLine, ArrowUpToLine, Copy, MoreHorizontal, StickyNote, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** The week operations a week guard can refuse. */
export type GuardedWeekItem = 'duplicate' | 'insertAbove' | 'insertBelow' | 'delete';

interface GuardedItemProps {
  blocked: () => string | undefined;
  disabled?: boolean;
  variant?: 'destructive';
  onSelect: () => void;
  children: ReactNode;
}

/** A menu item that is off, with the reason under it, when the week guard refuses it. Rendered only while open. */
function GuardedItem({ blocked, disabled = false, variant, onSelect, children }: GuardedItemProps) {
  const reason = blocked();
  return (
    <DropdownMenuItem variant={variant} disabled={disabled || Boolean(reason)} onSelect={onSelect} className={reason ? 'flex-wrap' : undefined}>
      {children}
      {reason && <span className="w-full text-meta text-muted-foreground">{reason}</span>}
    </DropdownMenuItem>
  );
}

interface Props {
  /** Why the week guard refuses an item, if it does. */
  blockedReason?: (item: GuardedWeekItem) => string | undefined;
  weekNumber: number;
  sessionCount: number;
  /** The only week cannot be deleted: a template needs one. */
  onlyWeek: boolean;
  onDuplicate: () => void;
  onInsertAbove: () => void;
  onInsertBelow: () => void;
  onClear: () => void;
  onDelete: () => void;
  /** The week has a note: the item reads "Edit" instead of "Add". */
  hasNote?: boolean;
  /** Opens the week's note strip; without it the item is not shown. */
  onNote?: () => void;
  /** Why clearing is off: nothing in the week can be removed. */
  clearDisabledReason?: string;
}

/** The "..." menu of a week row. Deleting a week that holds sessions asks first. */
export default function TemplateWeekMenu({
  weekNumber,
  sessionCount,
  onlyWeek,
  blockedReason,
  onDuplicate,
  onInsertAbove,
  onInsertBelow,
  onClear,
  onDelete,
  hasNote = false,
  onNote,
  clearDisabledReason,
}: Props) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  // Picking the note item hands focus to the note field, so the closing menu must not take it back.
  const keepFocus = useRef(false);
  const base = 'trainingTemplates.editor.weekOps';

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t(`${base}.menuLabel`, { number: weekNumber })}
            className="mt-0.5 -ml-1 flex w-fit cursor-pointer items-center rounded-md px-1 text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-56"
          onCloseAutoFocus={(event) => {
            if (keepFocus.current) {
              event.preventDefault();
              keepFocus.current = false;
            }
          }}
        >
          <DropdownMenuLabel className="text-meta font-bold tracking-wider text-muted-foreground uppercase">
            {t(`${base}.menuEyebrow`, { number: weekNumber })}
          </DropdownMenuLabel>
          <GuardedItem blocked={() => blockedReason?.('duplicate')} onSelect={onDuplicate}>
            <Copy aria-hidden="true" />
            {t(`${base}.duplicate`)}
          </GuardedItem>
          <GuardedItem blocked={() => blockedReason?.('insertAbove')} onSelect={onInsertAbove}>
            <ArrowUpToLine aria-hidden="true" />
            {t(`${base}.insertAbove`)}
          </GuardedItem>
          <GuardedItem blocked={() => blockedReason?.('insertBelow')} onSelect={onInsertBelow}>
            <ArrowDownToLine aria-hidden="true" />
            {t(`${base}.insertBelow`)}
          </GuardedItem>
          <GuardedItem blocked={() => clearDisabledReason} onSelect={onClear}>
            <X aria-hidden="true" />
            {t(`${base}.clear`)}
          </GuardedItem>
          {onNote && (
            <DropdownMenuItem
              onSelect={() => {
                keepFocus.current = true;
                onNote();
              }}
            >
              <StickyNote aria-hidden="true" />
              {t(hasNote ? 'trainingTemplates.editor.notes.weekEdit' : 'trainingTemplates.editor.notes.weekAdd')}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <GuardedItem
            blocked={() => blockedReason?.('delete')}
            variant="destructive"
            disabled={onlyWeek}
            onSelect={() => {
              if (sessionCount > 0) {
                setConfirming(true);
              } else {
                onDelete();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
            {t(`${base}.delete`)}
          </GuardedItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t(`${base}.deleteTitle`, { number: weekNumber })}</DialogTitle>
            <DialogDescription>{t(`${base}.deleteBody`, { count: sessionCount })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              {t(`${base}.cancel`)}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                onDelete();
              }}
            >
              {t(`${base}.deleteConfirm`)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
