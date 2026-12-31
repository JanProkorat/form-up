import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDragOperation, useDraggable, useDroppable } from '@dnd-kit/react';
import { Lock } from 'lucide-react';
import type { MuscleGroup, TrainingSession } from '@/api/generated';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { StatusChip } from '@/components/training/plan-editor/PlanMarks';
import { CHIP_ACCEPTS, CHIP_DRAG, chipDropId } from '@/components/training/templates/editor/template-editor-drag';
import {
  sessionBarSegments,
  sessionBodyParts,
  sessionMinutes,
  type SessionBarSegment,
} from '@/components/training/templates/editor/templateEditorModel';
import { FORMAT_ICONS, FORMAT_NAME_KEYS } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';
import { WORKOUT_DRAG } from '@/components/training/sessions/editor/session-editor-drag';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { POPUP_EDGE, useSessionPopupPlacement } from '@/components/training/templates/editor/useSessionPopupPlacement';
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
  /** Main muscles per exercise external id, from the template detail. */
  bodyParts?: Record<string, MuscleGroup[]>;
}

/** Body-part chips shown on a tile before the rest fold into "+N". */
const VISIBLE_MUSCLES = 2;

function BodyPartChip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="max-w-full truncate rounded-full bg-training-soft px-1.5 text-meta font-semibold text-training-ink">
      {children}
    </span>
  );
}

interface SegmentPopoverProps {
  segment: SessionBarSegment;
  open: boolean;
  children: ReactNode;
}

/** Radix's positioning wrapper around the card would otherwise still catch the pointer. */
function letPointerThrough(card: HTMLDivElement | null) {
  if (card?.parentElement) {
    card.parentElement.style.pointerEvents = 'none';
  }
}

/** The hover card of one bar segment: the workout's format, name, minutes and body parts. */
function SegmentPopover({ segment, open, children }: SegmentPopoverProps) {
  const { t } = useTranslation();
  const Icon = FORMAT_ICONS[segment.format];
  const formatName = t(FORMAT_NAME_KEYS[segment.format]);
  return (
    <Popover open={open}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      {open && (
        <PopoverContent
          side="top"
          sideOffset={8}
          ref={letPointerThrough}
          data-testid="session-bar-popup"
          // Hover only: the card never takes focus or the pointer, so the tile below keeps both.
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="flex w-56 flex-col gap-1.5 rounded-xl border-line bg-card p-3"
        >
          <span className="flex items-center gap-1.5">
            <span
              role="img"
              aria-label={formatName}
              className="flex size-5 shrink-0 items-center justify-center rounded-full"
              style={{ background: FORMAT_BG_COLORS[segment.format], color: FORMAT_COLORS[segment.format] }}
            >
              <Icon className="size-3" aria-hidden="true" />
            </span>
            <span className="min-w-0 truncate text-copy font-bold text-ink">{segment.name || formatName}</span>
          </span>
          <span className="text-meta text-muted-foreground">
            {formatName} · {t('trainingTemplates.editor.program.minutes', { count: segment.minutes })}
          </span>
          {segment.bodyParts.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {segment.bodyParts.map((muscle) => (
                <BodyPartChip key={muscle}>{t(`enums.muscleGroup.${muscle}`)}</BodyPartChip>
              ))}
            </span>
          )}
        </PopoverContent>
      )}
    </Popover>
  );
}

/**
 * One session on a day: orange top border, name, a bar with a segment per workout (width = minutes, colour = format),
 * minutes and workout count, and body-part chips. Hovering a segment shows that workout; a click opens the popover.
 */
export default function TemplateSessionChip({ session, selected, readOnly, onOpen, popover, onClosePopover, bodyParts }: Props) {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<number | null>(null);
  const segments = useMemo(() => sessionBarSegments(session, bodyParts), [session, bodyParts]);
  const muscles = useMemo(() => sessionBodyParts(segments), [segments]);
  const sessionId = session.sessionId ?? '';
  const name = session.name ?? '';
  const { decor, refusedSessions } = usePlanEditorHost();
  const mark = decor?.session(sessionId);
  const refused = Boolean(mark?.conflict) || Boolean(refusedSessions?.has(sessionId));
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
  const boundary = usePopoverBoundary();
  const tileRef = useRef<HTMLDivElement | null>(null);
  const placement = useSessionPopupPlacement(selected && popover !== undefined, tileRef, boundary?.[0] ?? null);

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
            tileRef.current = element;
            // A client plan's locked tile stays unregistered: a disabled draggable is announced as disabled.
            dragRef(mark && readOnly ? null : element);
            dropRef(element);
          }}
          className={cn(
            'rounded-lg border border-line border-t-4 border-t-training bg-card shadow-panel',
            isDragging && 'opacity-50',
            // A light tint, so the status chip stays distinct on it. The top border is named again after the side colour.
            mark?.status === 'done' && 'border-success/25 border-t-training bg-success-soft/40',
            mark?.status === 'partly' && 'border-caution-ink/30 border-t-training bg-caution-soft/40',
            mark?.status === 'missed' && 'border-t-line bg-muted',
            mark && '@container',
            (joinedByDrop || selected) && 'border-ink border-t-ink ring-2 ring-ink',
            refused && 'border-destructive border-t-destructive ring-2 ring-destructive',
          )}
          data-conflict={refused ? '' : undefined}
        >
          <button
            type="button"
            data-testid="template-session-chip"
            aria-expanded={popover !== undefined ? selected : undefined}
            aria-label={[t('trainingTemplates.editor.program.openSession', { name }), mark?.label, mark?.locked ? t('clientTrainingEditor.status.locked') : undefined]
              .filter(Boolean)
              .join(', ')}
            onClick={() => onOpen(sessionId)}
            className={cn(
              'flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              !readOnly && 'cursor-grab active:cursor-grabbing',
            )}
          >
            <span className="flex min-w-0 items-center gap-1">
              <span className={cn('min-w-0 flex-1 truncate text-copy font-bold', mark?.status === 'missed' ? 'text-muted-foreground' : 'text-ink')}>{name}</span>
              {mark?.locked && <Lock data-testid="chip-lock" className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />}
            </span>
            {segments.length > 0 && (
              <span
                data-testid="session-bar"
                className={cn('flex h-1.5 w-full gap-0.5', mark?.status === 'missed' && 'opacity-40')}
                onPointerLeave={() => setHovered(null)}
              >
                {segments.map((segment, index) => (
                  <SegmentPopover key={index} segment={segment} open={hovered === index && !selected && !isDragging}>
                    <span
                      data-testid="session-bar-segment"
                      aria-hidden="true"
                      onPointerEnter={() => setHovered(index)}
                      className={cn(
                        'h-full min-w-1.5 rounded-sm transition-opacity duration-150 motion-reduce:transition-none',
                        hovered !== null && hovered !== index && 'opacity-35',
                        hovered === index && 'outline-2 outline-offset-1 outline-ink',
                      )}
                      // Width follows the workout's minutes; colour is its format's: both are runtime values.
                      style={{ flexGrow: Math.max(segment.minutes, 1), flexBasis: 0, background: FORMAT_COLORS[segment.format] }}
                    />
                  </SegmentPopover>
                ))}
              </span>
            )}
            {/* Two unbreakable parts: a narrow column wraps the workout count onto its own line instead of overflowing. */}
            <span className="flex flex-wrap gap-x-1 text-meta text-muted-foreground">
              <span className="whitespace-nowrap">{t('trainingTemplates.editor.program.minutes', { count: sessionMinutes(session) })}</span>
              {segments.length > 0 && (
                <span className="whitespace-nowrap">· {t('trainingTemplates.editor.popover.blockCount', { count: segments.length })}</span>
              )}
            </span>
            {mark?.status && mark.label && <StatusChip status={mark.status} label={mark.label} compact />}
            {!mark?.status && muscles.length > 0 && (
              <span aria-label={t('trainingTemplates.editor.info.bodyParts')} className="flex min-w-0 flex-wrap gap-1">
                {muscles.slice(0, VISIBLE_MUSCLES).map((muscle) => (
                  <BodyPartChip key={muscle}>{t(`enums.muscleGroup.${muscle}`)}</BodyPartChip>
                ))}
                {muscles.length > VISIBLE_MUSCLES && (
                  <BodyPartChip title={muscles.slice(VISIBLE_MUSCLES).map((muscle) => t(`enums.muscleGroup.${muscle}`)).join(', ')}>
                    {t('trainingTemplates.editor.program.moreBodyParts', { count: muscles.length - VISIBLE_MUSCLES })}
                  </BodyPartChip>
                )}
              </span>
            )}
          </button>
        </div>
      </PopoverAnchor>
      {selected && popover !== undefined && (
        <PopoverContent
          // Beside the tile, not above or below: the popup is taller than a week row, and the grid's full height is
          // free at the side.
          side={placement.side}
          align="center"
          collisionBoundary={boundary}
          // No top padding, like the meal popup: the card may reach the top of the scroll area but never the fixed header.
          collisionPadding={{ top: 0, right: POPUP_EDGE, bottom: POPUP_EDGE, left: POPUP_EDGE }}
          sideOffset={placement.sideOffset}
          data-testid="session-popover"
          data-session-popover
          className="max-h-(--radix-popover-content-available-height) w-145 max-w-(--radix-popover-content-available-width) overflow-y-auto rounded-2xl border-line bg-card p-5"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            // Escape while renaming takes back the typing only (the field handles it); the popover stays.
            if (event.target instanceof Element && event.target.closest('[data-escape-local]')) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            const target = event.target;
            // The library and Undo/Redo stay usable while a session is open, and a tile click decides open/close itself.
            if (target instanceof Element && target.closest('[data-template-library],[data-testid="template-session-chip"],[data-editor-history]')) {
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
