import { useLayoutEffect, useRef, type ReactNode } from 'react';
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

/** Thickness of the insertion line in px; a measured placement, the colour is the nutrition token. */
const LINE_THICKNESS = 4;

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
      className={cn(
        className,
        over && 'rounded-xl bg-nutrition-soft outline-2 -outline-offset-2 outline-nutrition outline-dashed',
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
}

interface LinePlace {
  left: number;
  top: number;
  width: number;
  height: number;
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
export function LabelGapLine({ axis, before }: GapLineProps) {
  const ref = useRef<HTMLSpanElement>(null);

  // The placement is written straight to the element: it comes from measuring the DOM, and a state round trip
  // would paint one frame with the line in the wrong place.
  useLayoutEffect(() => {
    const line = ref.current;
    const grid = line?.parentElement;
    if (!line || !grid) {
      return;
    }
    const place = (box: LinePlace) => {
      line.style.left = `${box.left}px`;
      line.style.top = `${box.top}px`;
      line.style.width = `${box.width}px`;
      line.style.height = `${box.height}px`;
      line.style.visibility = 'visible';
    };
    const frame = (index: number) =>
      grid.querySelector(`[data-testid="${axis}-label-frame"][data-index="${index}"]`)?.getBoundingClientRect() ?? null;
    const origin = grid.getBoundingClientRect();
    const previous = frame(before - 1);
    const next = frame(before);
    if (!previous && !next) {
      return;
    }
    if (axis === 'row') {
      const centre = gapCentre(previous?.bottom ?? null, next?.top ?? null) - origin.top;
      place({ left: 0, top: centre - LINE_THICKNESS / 2, width: grid.clientWidth, height: LINE_THICKNESS });
    } else {
      const centre = gapCentre(previous?.right ?? null, next?.left ?? null) - origin.left;
      place({ left: centre - LINE_THICKNESS / 2, top: 0, width: LINE_THICKNESS, height: grid.clientHeight });
    }
  }, [axis, before]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-testid="label-gap-line"
      data-axis={axis}
      data-before={before}
      className="pointer-events-none invisible absolute z-20 rounded-full bg-nutrition"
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
