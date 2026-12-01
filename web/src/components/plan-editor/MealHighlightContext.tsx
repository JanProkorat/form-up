import { createContext, useContext, useId, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { EditorDocument } from '@/components/plan-editor/plan-editor-types';
import { cn } from '@/lib/utils';

/** Where a meal sits in the plan: zero-based week index, weekday (1-7) and the meal's id. */
export interface MealLocation {
  weekIndex: number;
  dayOfWeek: number;
  mealId: string;
}

/** What a host gives the editor so it can mark meals by key (e.g. an allergen) and step through them. */
export interface MealHighlightHost {
  /** The meals of the current document to mark for a key, in plan order. */
  locate: (doc: EditorDocument, key: string) => MealLocation[];
  /** Text read out for each marked tile, e.g. "Contains gluten". */
  describe: (key: string) => string;
}

/** What the host's info panel drives: the active key, the position in its list, and show / step / hide. */
export interface MealHighlightControl {
  activeKey: string | null;
  /** Zero-based position of the active meal in the key's list; -1 while nothing is active. */
  activeIndex: number;
  total: number;
  /** Names of the active meal's day, kind and week, for an announcement; null while nothing is active. */
  activeMeal: { day: string; meal: string; weekNumber: number } | null;
  /** Jumps to the key's first meal and marks all of them. */
  show: (key: string) => void;
  /** Steps the active meal by one, wrapping at the ends. */
  step: (delta: 1 | -1) => void;
  hide: () => void;
}

/** The meals the host asked the grid to mark (e.g. those containing an allergen) and the one the coach stepped to. */
export interface MealHighlightModel {
  /** Short text announced for each marked tile, e.g. "Contains Gluten". */
  description: string;
  marked: ReadonlySet<string>;
  activeMealId: string | null;
}

export const MealHighlightContext = createContext<MealHighlightModel | null>(null);

export interface MealHighlight {
  marked: boolean;
  active: boolean;
  /** Ring classes for the tile; the tile adds them before its selected and rejected rings so those win. */
  className: string | undefined;
  /** Id of the hidden description the tile points `aria-describedby` at. */
  descriptionId: string | undefined;
  /** The hidden description and the corner badge; render inside the tile. */
  adornments: ReactNode;
}

/** How one meal tile is marked; unmarked (and in editors without a provider) when the host marks nothing. */
export function useMealHighlight(mealId: string | undefined): MealHighlight {
  const model = useContext(MealHighlightContext);
  const id = useId();
  const marked = model !== null && mealId !== undefined && model.marked.has(mealId);
  if (!model || !marked) {
    return { marked: false, active: false, className: undefined, descriptionId: undefined, adornments: null };
  }
  const active = model.activeMealId === mealId;
  return {
    marked,
    active,
    className: cn(
      'relative border-solid border-marker-text ring-2 ring-marker-text/40',
      active && 'ring-4 ring-marker-text',
    ),
    descriptionId: id,
    adornments: (
      <>
        <span id={id} className="sr-only">
          {model.description}
        </span>
        <span
          aria-hidden="true"
          data-testid="meal-highlight-badge"
          className="pointer-events-none absolute -top-2 -left-2 flex size-5 items-center justify-center rounded-full bg-marker-solid text-card ring-2 ring-card"
        >
          <TriangleAlert className="size-3" />
        </span>
      </>
    ),
  };
}
