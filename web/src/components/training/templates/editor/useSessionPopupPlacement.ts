import { useLayoutEffect, useState, type RefObject } from 'react';

/** The popup's full width in px: `w-145` on its card. */
const POPUP_WIDTH = 580;
/** Gap between the popup and its tile. */
const GAP = 8;
/** Room kept between the popup and the edge of the scroll area. */
export const POPUP_EDGE = 16;

export interface PopupPlacement {
  side: 'left' | 'right';
  /** Negative when neither side fits the full width: the popup then slides over its tile instead of getting narrower. */
  sideOffset: number;
}

interface Span {
  left: number;
  right: number;
}

/** The side of the tile with more room, and how far from the tile the popup starts so that it keeps its full width. */
export function popupPlacement(tile: Span, area: Span): PopupPlacement {
  const roomLeft = tile.left - area.left - POPUP_EDGE;
  const roomRight = area.right - tile.right - POPUP_EDGE;
  const width = Math.min(POPUP_WIDTH, area.right - area.left - 2 * POPUP_EDGE);
  return {
    side: roomLeft > roomRight ? 'left' : 'right',
    sideOffset: Math.min(GAP, Math.max(roomLeft, roomRight) - width),
  };
}

/** Placement of the open session popup, measured before it paints and again when the scroll area changes size. */
export function useSessionPopupPlacement(open: boolean, tile: RefObject<HTMLElement | null>, area: Element | null): PopupPlacement {
  const [placement, setPlacement] = useState<PopupPlacement>({ side: 'right', sideOffset: GAP });
  useLayoutEffect(() => {
    if (!open || !area) {
      return;
    }
    const measure = () => {
      if (tile.current) {
        setPlacement(popupPlacement(tile.current.getBoundingClientRect(), area.getBoundingClientRect()));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [open, tile, area]);
  return placement;
}
