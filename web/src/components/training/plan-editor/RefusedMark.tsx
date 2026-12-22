import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { usePopoverBoundary } from '@/components/plan-editor/PopoverBoundary';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface Props {
  label: string;
  title: string;
  titleId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** The "!" on a refused tile or day. Its popup sits beside that tile or day, so the outline stays in view. */
export default function RefusedMark({ label, title, titleId, open, onOpenChange, children }: Props) {
  const { t } = useTranslation();
  const boundary = usePopoverBoundary();
  const trigger = useRef<HTMLButtonElement>(null);
  const outlined = useRef({
    getBoundingClientRect: () => {
      const target = trigger.current?.closest('[data-chip-slot],[data-day-cell]') ?? trigger.current;
      return target?.getBoundingClientRect() ?? new DOMRect();
    },
  });
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={outlined} />
      <PopoverTrigger asChild>
        <button
          ref={trigger}
          type="button"
          aria-label={label}
          className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-destructive text-meta font-bold text-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          !
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        collisionBoundary={boundary}
        collisionPadding={{ top: 0, right: 16, bottom: 16, left: 16 }}
        aria-labelledby={titleId}
        className="flex w-72 flex-col gap-2 rounded-xl border-destructive bg-card p-3"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="flex items-start gap-2">
          <h2 id={titleId} className="min-w-0 flex-1 text-copy font-bold text-ink">
            {title}
          </h2>
          <button
            type="button"
            aria-label={t('trainingTemplates.editor.popover.close')}
            onClick={() => onOpenChange(false)}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </PopoverContent>
    </Popover>
  );
}
