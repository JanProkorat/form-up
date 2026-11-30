import { useLayoutEffect, useState, type RefObject } from 'react';

/** True while the one-line copy fits the slot's width; re-measured on resize, font load and `contentKey` change. */
export function useFitsOneLine(
  slotRef: RefObject<HTMLElement | null>,
  copyRef: RefObject<HTMLElement | null>,
  contentKey: string,
): boolean {
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    const copy = copyRef.current;
    if (!slot || !copy) {
      return;
    }
    const measure = () => setFits(copy.scrollWidth <= slot.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) {
        measure();
      }
    });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [slotRef, copyRef, contentKey]);

  return fits;
}
