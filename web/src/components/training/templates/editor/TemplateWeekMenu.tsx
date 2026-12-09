import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownToLine, ArrowUpToLine, Copy, MoreHorizontal, Trash2, X } from 'lucide-react';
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

interface Props {
  weekNumber: number;
  sessionCount: number;
  /** The only week cannot be deleted: a template needs one. */
  onlyWeek: boolean;
  onDuplicate: () => void;
  onInsertAbove: () => void;
  onInsertBelow: () => void;
  onClear: () => void;
  onDelete: () => void;
}

/** The "..." menu of a week row. Deleting a week that holds sessions asks first. */
export default function TemplateWeekMenu({ weekNumber, sessionCount, onlyWeek, onDuplicate, onInsertAbove, onInsertBelow, onClear, onDelete }: Props) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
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
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel className="text-meta font-bold tracking-wider text-muted-foreground uppercase">
            {t(`${base}.menuEyebrow`, { number: weekNumber })}
          </DropdownMenuLabel>
          <DropdownMenuItem onSelect={onDuplicate}>
            <Copy aria-hidden="true" />
            {t(`${base}.duplicate`)}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onInsertAbove}>
            <ArrowUpToLine aria-hidden="true" />
            {t(`${base}.insertAbove`)}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onInsertBelow}>
            <ArrowDownToLine aria-hidden="true" />
            {t(`${base}.insertBelow`)}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onClear}>
            <X aria-hidden="true" />
            {t(`${base}.clear`)}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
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
          </DropdownMenuItem>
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
