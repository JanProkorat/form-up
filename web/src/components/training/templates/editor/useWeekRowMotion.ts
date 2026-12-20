import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const ROW_MS = 260;
const ROW_EASING = 'cubic-bezier(0.2, 0, 0, 1)';
/** Matches the gap-2.5 between week rows: a row of zero height still leaves its gap, so the motion takes it too. */
const ROW_GAP_PX = 10;
/** A reveal that no commit picks up within this long (a refused or no-op change) is dropped. */
const REQUEST_TTL_MS = 2000;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findRow(root: HTMLElement, weekNumber: number): HTMLElement | null {
  // A dragged week leaves a placeholder copy in the drag library; skip it, as useGridFlip does.
  const rows = root.querySelectorAll<HTMLElement>(`[data-week-row="${weekNumber}"]`);
  return Array.from(rows).find((row) => !row.closest('[data-dnd-placeholder]')) ?? null;
}

function canAnimate(row: HTMLElement | null): row is HTMLElement {
  // jsdom has no Web Animations API; the change then just happens without motion.
  return row !== null && typeof row.animate === 'function' && !prefersReducedMotion();
}

/** Frames from a closed row (no height, no gap, faded) to the row as it is laid out. */
function openFrames(row: HTMLElement): Keyframe[] {
  const height = `${row.getBoundingClientRect().height}px`;
  return [
    { height: '0px', marginBottom: `-${ROW_GAP_PX}px`, opacity: 0, paddingTop: '0px', paddingBottom: '0px' },
    { height, marginBottom: '0px', opacity: 1 },
  ];
}

/**
 * Week rows growing open when a week is added and folding shut before one is deleted. Rows are keyed by week number,
 * so the row that changes is named by number: the weeks below move with its height. Nothing plays for users who
 * prefer reduced motion.
 */
export function useWeekRowMotion(root: HTMLElement | null, content: unknown) {
  const revealRef = useRef<number | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  // A folded row stays folded until the commit without its week replaces it.
  const foldedRef = useRef<{ row: HTMLElement; animation: Animation } | null>(null);

  /** Runs `change`, and grows the row that then holds `weekNumber` open, if `change` went through. */
  const reveal = useCallback((weekNumber: number, change: () => boolean) => {
    window.clearTimeout(timerRef.current);
    revealRef.current = weekNumber;
    if (!change()) {
      revealRef.current = null;
      return;
    }
    timerRef.current = window.setTimeout(() => {
      revealRef.current = null;
    }, REQUEST_TTL_MS);
  }, []);

  /** Folds the row of `weekNumber` shut, then runs `change` (the delete); a refused delete unfolds the row again. */
  const fold = useCallback(
    (weekNumber: number, change: () => boolean) => {
      const row = root ? findRow(root, weekNumber) : null;
      if (!canAnimate(row)) {
        change();
        return;
      }
      const animation = row.animate(openFrames(row).reverse(), { duration: ROW_MS, easing: ROW_EASING, fill: 'forwards' });
      row.style.overflow = 'hidden';
      void animation.finished.then(
        () => {
          foldedRef.current = { row, animation };
          if (!change()) {
            animation.cancel();
            row.style.overflow = '';
            foldedRef.current = null;
          }
        },
        () => {
          row.style.overflow = '';
        },
      );
    },
    [root],
  );

  useLayoutEffect(() => {
    // The deleted week is gone from the document: its row now shows the week below, so drop the fold.
    const folded = foldedRef.current;
    if (folded) {
      folded.animation.cancel();
      folded.row.style.overflow = '';
      foldedRef.current = null;
    }
    const weekNumber = revealRef.current;
    if (weekNumber === null || !root) {
      return;
    }
    revealRef.current = null;
    window.clearTimeout(timerRef.current);
    const row = findRow(root, weekNumber);
    if (!canAnimate(row)) {
      return;
    }
    row.style.overflow = 'hidden';
    const animation = row.animate(openFrames(row), { duration: ROW_MS, easing: ROW_EASING });
    const done = () => {
      row.style.overflow = '';
    };
    void animation.finished.then(done, done);
  }, [root, content]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  return { reveal, fold };
}
