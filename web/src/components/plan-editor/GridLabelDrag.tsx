import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { RestrictToHorizontalAxis, RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers';
import { useDraggable } from '@dnd-kit/react';
import { cn } from '@/lib/utils';
import {
  DAY_LABEL_DRAG,
  DAY_LABEL_KEY_SHORTCUTS,
  LABEL_SENSORS,
  moveDirection,
  ROW_LABEL_DRAG,
  ROW_LABEL_KEY_SHORTCUTS,
  sideDirection,
} from '@/components/plan-editor/plan-editor-library';
import type { LabelAxis } from '@/components/plan-editor/plan-editor-ops';

interface LabelProps {
  axis: LabelAxis;
  weekIndex: number;
  /** The row index of a row label, the weekday (1-7) of a day label. */
  index: number;
}

function dragData({ axis, weekIndex, index }: LabelProps) {
  return axis === 'row'
    ? { type: ROW_LABEL_DRAG, weekIndex, rowIndex: index }
    : { type: DAY_LABEL_DRAG, weekIndex, dayOfWeek: index };
}

interface FrameProps extends LabelProps {
  /** The pointer is over this label's band while another label of the same kind is dragged. */
  over?: boolean;
  className?: string;
  children: ReactNode;
}

/** The cell around a label: it lights up while it is the target of a label drag. */
export function LabelFrame({ axis, index, over = false, className, children }: FrameProps) {
  return (
    <span
      data-testid={`${axis}-label-frame`}
      data-index={index}
      data-over={over ? 'true' : undefined}
      // The outline is always there, transparent at rest, so it fades in and out instead of popping. The corners round
      // only while it shows: the row label's sticky background keeps its square corners at rest.
      className={cn(
        className,
        'outline-2 -outline-offset-2 outline-dashed outline-transparent transition-[outline-color,background-color,border-radius] duration-150 ease-out motion-reduce:transition-none',
        over && 'rounded-xl bg-nutrition-soft outline-nutrition',
      )}
    >
      {children}
    </span>
  );
}

interface GapLineProps {
  axis: LabelAxis;
  /** The row index or weekday the line sits before; one past the last index puts it after the last. */
  before: number;
  /** False while the line fades out after the pointer left the gap; it stays at its last gap meanwhile. */
  shown?: boolean;
}

/** The line's measured box; a null size leaves that side to its CSS thickness. */
interface LinePlace {
  left: number;
  top: number;
  width: number | null;
  height: number | null;
}

/** The middle of the space between two label frames, or just outside the outer edge when there is no neighbour. */
function gapCentre(previous: number | null, next: number | null): number {
  if (previous !== null && next !== null) {
    return (previous + next) / 2;
  }
  return previous ?? next ?? 0;
}

/**
 * The line shown between two rows (horizontal) or two days (vertical) while a label is dragged over the gap there.
 * It sits inside the grid, which must be its positioned parent, and is placed from the label frames as they are now.
 */
export function LabelGapLine({ axis, before, shown = true }: GapLineProps) {
  const ref = useRef<HTMLSpanElement>(null);

  // The placement is written straight to the element: it comes from measuring the DOM, and a state round trip
  // would paint one frame with the line in the wrong place. It is measured again on any scroll or resize while shown.
  useLayoutEffect(() => {
    const line = ref.current;
    const grid = line?.parentElement;
    if (!line || !grid) {
      return;
    }
    const place = (box: LinePlace) => {
      line.style.left = `${box.left}px`;
      line.style.top = `${box.top}px`;
      line.style.width = box.width === null ? '' : `${box.width}px`;
      line.style.height = box.height === null ? '' : `${box.height}px`;
      line.style.visibility = 'visible';
    };
    const frame = (index: number) =>
      grid.querySelector(`[data-testid="${axis}-label-frame"][data-index="${index}"]`)?.getBoundingClientRect() ?? null;
    const measure = () => {
      const origin = grid.getBoundingClientRect();
      const previous = frame(before - 1);
      const next = frame(before);
      if (!previous && !next) {
        return;
      }
      // Offsets count from the grid's content box, so a grid that scrolls itself keeps the line on the gap.
      if (axis === 'row') {
        const centre = gapCentre(previous?.bottom ?? null, next?.top ?? null) - origin.top + grid.scrollTop;
        place({ left: 0, top: centre, width: grid.scrollWidth, height: null });
      } else {
        const centre = gapCentre(previous?.right ?? null, next?.left ?? null) - origin.left + grid.scrollLeft;
        place({ left: centre, top: 0, width: null, height: grid.scrollHeight });
      }
    };
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [axis, before]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      // A fading line is no longer a drop target, so tests and tools only see the shown one.
      data-testid={shown ? 'label-gap-line' : undefined}
      data-axis={axis}
      data-before={before}
      // Same 2 px line as the training editor; the thickness lives here, the measured position inline. It fades in and
      // out and glides from gap to gap.
      className={cn(
        'pointer-events-none invisible absolute z-20 rounded-full bg-nutrition transition-[opacity,left,top] duration-150 ease-out motion-reduce:transition-none',
        axis === 'row' ? 'h-0.5 -translate-y-1/2' : 'w-0.5 -translate-x-1/2',
        !shown && 'opacity-0',
      )}
    />
  );
}

interface HandleProps extends LabelProps {
  /** Accessible name of the handle; starts with the visible label. */
  ariaLabel: string;
  /** Alt+Arrow on the focused handle: moves onto the neighbouring row (up/down) or day (left/right). */
  onKeyMove: (direction: -1 | 1) => void;
  children: ReactNode;
}

/** The part of a label that drags and takes focus: just the text, so the buttons beside it keep working. */
export function LabelHandle({ axis, weekIndex, index, ariaLabel, onKeyMove, children }: HandleProps) {
  const { ref, isDragging } = useDraggable({
    id: `${axis}-label:${weekIndex}:${index}`,
    data: dragData({ axis, weekIndex, index }),
    sensors: LABEL_SENSORS,
    // A row only moves up or down and a day only left or right: the dragged tiles stay in line with the grid.
    modifiers: [axis === 'row' ? RestrictToVerticalAxis : RestrictToHorizontalAxis],
  });
  return (
    <span
      ref={ref}
      role="button"
      tabIndex={0}
      data-testid={`${axis}-label`}
      data-index={index}
      aria-label={ariaLabel}
      aria-keyshortcuts={axis === 'row' ? ROW_LABEL_KEY_SHORTCUTS : DAY_LABEL_KEY_SHORTCUTS}
      onKeyDown={(event) => {
        const direction = axis === 'row' ? moveDirection(event) : sideDirection(event);
        if (direction) {
          event.preventDefault();
          onKeyMove(direction);
        }
      }}
      className={cn(
        'cursor-grab rounded-md outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing',
        isDragging && 'opacity-50',
      )}
    >
      {children}
    </span>
  );
}
