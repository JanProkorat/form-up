import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDragOperation, useDraggable, useDroppable } from '@dnd-kit/react';
import type { TrainingSession } from '@/api/generated';
import { CHIP_ACCEPTS, CHIP_DRAG, chipDropId } from '@/components/training/templates/editor/template-editor-drag';
import { sessionFormats, sessionMinutes } from '@/components/training/templates/editor/templateEditorModel';
import { FORMAT_ICONS, FORMAT_NAME_KEYS } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';
import { WORKOUT_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { usePopoverBoundary } from '@/components/plan-editor/PopoverBoundary';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Props {
  session: TrainingSession;
  /** The chip whose popover is open. */
  selected: boolean;
  /** Another coach's template: the chip opens but does not drag or take drops. */
  readOnly: boolean;
  /** Toggles the popover. */
  onOpen: (sessionId: string) => void;
  /** The popover's body; rendered beside the chip while it is selected. */
  popover?: ReactNode;
  onClosePopover?: () => void;
}

/** One session on a day: orange top border, name, minutes and an icon per non-Standard format. Click opens its popover. */
export default function TemplateSessionChip({ session, selected, readOnly, onOpen, popover, onClosePopover }: Props) {
  const { t } = useTranslation();
  const sessionId = session.sessionId ?? '';
  const name = session.name ?? '';
  const { ref: dragRef, isDragging } = useDraggable({
    id: `chip:${sessionId}`,
    type: CHIP_DRAG,
    data: { kind: 'chip', sessionId },
    disabled: readOnly,
    sensors: LIBRARY_SENSORS,
  });
  const { ref: dropRef, isDropTarget } = useDroppable({ id: chipDropId(sessionId), accept: CHIP_ACCEPTS, disabled: readOnly });
  const { source } = useDragOperation();
  // Only a workout joins the chip's session; every other drag lands on the chip's day and the day shows it.
  const joinedByDrop = isDropTarget && source?.type === WORKOUT_DRAG;
  const formats = sessionFormats(session);
  const boundary = usePopoverBoundary();

  return (
    <Popover
      open={selected && popover !== undefined}
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          onClosePopover?.();
        }
      }}
    >
      <PopoverAnchor asChild>
        <div
          ref={(element) => {
            dragRef(element);
            dropRef(element);
          }}
          className={cn(
            'rounded-lg border border-line border-t-4 border-t-training bg-card shadow-panel',
            isDragging && 'opacity-50',
            (joinedByDrop || selected) && 'border-ink border-t-ink ring-2 ring-ink',
          )}
        >
          <button
            type="button"
            data-testid="template-session-chip"
            aria-expanded={popover !== undefined ? selected : undefined}
            aria-label={t('trainingTemplates.editor.program.openSession', { name })}
            onClick={() => onOpen(sessionId)}
            className={cn(
              'flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              !readOnly && 'cursor-grab active:cursor-grabbing',
            )}
          >
            <span className="truncate text-copy font-bold text-ink">{name}</span>
            <span className="flex flex-wrap items-center justify-between gap-1">
              <span className="shrink-0 text-meta whitespace-nowrap text-muted-foreground">{t('trainingTemplates.editor.program.minutes', { count: sessionMinutes(session) })}</span>
              <span className="flex items-center gap-0.5">
                {formats.map((format) => {
                  const Icon = FORMAT_ICONS[format];
                  return (
                    <span
                      key={format}
                      role="img"
                      aria-label={t(FORMAT_NAME_KEYS[format])}
                      title={t(FORMAT_NAME_KEYS[format])}
                      className="flex size-5 shrink-0 items-center justify-center rounded-full"
                      style={{ background: FORMAT_BG_COLORS[format], color: FORMAT_COLORS[format] }}
                    >
                      <Icon className="size-3" aria-hidden="true" />
                    </span>
                  );
                })}
              </span>
            </span>
          </button>
        </div>
      </PopoverAnchor>
      {selected && popover !== undefined && (
        <PopoverContent
          side="bottom"
          align="center"
          collisionBoundary={boundary}
          // No top padding, like the meal popup: the card may reach the top of the scroll area but never the fixed header.
          collisionPadding={{ top: 0, right: 16, bottom: 16, left: 16 }}
          sideOffset={8}
          data-testid="session-popover"
          data-session-popover
          className="max-h-(--radix-popover-content-available-height) w-145 max-w-(--radix-popover-content-available-width) overflow-y-auto rounded-2xl border-line bg-card p-5"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            const target = event.target;
            // The library stays usable while a session is open, and a tile click decides open/close itself.
            if (target instanceof Element && target.closest('[data-template-library],[data-testid="template-session-chip"]')) {
              event.preventDefault();
            }
          }}
        >
          {popover}
        </PopoverContent>
      )}
    </Popover>
  );
}
