import { useTranslation } from 'react-i18next';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';

const WEEK_GRID_COLUMNS = 'grid-cols-[7rem_repeat(7,minmax(5rem,1fr))]';
const WIDE_WEEK_GRID_COLUMNS = 'grid-cols-[9.5rem_repeat(7,minmax(5rem,1fr))]';

/** One column template for the header and every week row. A client plan's publish button needs more room in German. */
export function useWeekGridColumns(): string {
  const { i18n } = useTranslation();
  const { decor } = usePlanEditorHost();
  return decor && i18n.language === 'de' ? WIDE_WEEK_GRID_COLUMNS : WEEK_GRID_COLUMNS;
}
