import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { DayHeader, DayTotalCell, MacroBar, WEEK_GRID_MIN_ROW_REM } from '@/components/plan-editor/WeekGrid';
import {
  DAY_ORDER,
  formatKcal,
  GRID_CLASS,
  mealRowLabel,
  STICKY_LABEL_CLASS,
  WEEK_GRID_CLASS,
  WEEK_GRID_SCROLLER_CLASS,
  weekGridRows,
} from '@/components/plan-editor/plan-editor-format';
import {
  MEAL_SHARE_PERCENT,
  mealItemCount,
  mealKcalStatus,
  mealTotals,
  type ShareStatus,
} from '@/components/plan-editor/plan-editor-nutrition';
import { rowMeal, weekRows } from '@/components/plan-editor/plan-editor-ops';
import type { EditorMeal, EditorWeek, PlanTargets } from '@/components/plan-editor/plan-editor-types';
import { MealKind } from '@/api/generated';

const CELL_CLASS: Record<ShareStatus, string> = {
  none: 'border-raised-line bg-raised',
  on: 'border-transparent bg-success-soft',
  over: 'border-transparent bg-training-soft',
  under: 'border-raised-line bg-raised',
};
const CAPTION_CLASS: Record<ShareStatus, string> = {
  none: 'text-muted-foreground',
  on: 'text-success-ink',
  over: 'text-training-ink',
  under: 'text-muted-foreground',
};

interface CellProps {
  meal: EditorMeal | undefined;
  rowLabel: string;
  dailyKcalTarget: number | undefined;
}

function NutritionCell({ meal, rowLabel, dailyKcalTarget }: CellProps) {
  const { t, i18n } = useTranslation();
  if (!meal || mealItemCount(meal) === 0) {
    return (
      <div
        data-testid="nutrition-cell"
        data-status="empty"
        className="flex min-h-0 items-center justify-center rounded-xl border border-dashed border-line text-copy text-faint"
      >
        —
      </div>
    );
  }
  const totals = mealTotals(meal);
  const result = mealKcalStatus(totals.kcal, meal.kind, dailyKcalTarget);
  const ownLabel = mealRowLabel(t, meal);
  const ownLabelDiffers = ownLabel !== rowLabel;
  const caption =
    result.status === 'on'
      ? t('planEditor.nutrition.onTarget')
      : result.status === 'none'
        ? null
        : `${result.deviationPercent > 0 ? '+' : '−'}${Math.abs(result.deviationPercent)} %`;

  return (
    <div
      data-testid="nutrition-cell"
      data-status={result.status}
      className={cn('flex min-h-0 min-w-0 flex-col justify-between gap-1 rounded-xl border p-3 shadow-raised', CELL_CLASS[result.status])}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        {ownLabelDiffers && (
          <span className="truncate text-label font-bold tracking-label text-nutrition-ink uppercase">
            {ownLabel}
          </span>
        )}
        <span className="flex flex-wrap items-baseline gap-x-1 font-display text-stat font-semibold text-ink">
          {formatKcal(totals.kcal, i18n.language)}
          <span className="text-body font-normal text-muted-foreground">{t('planEditor.nutrition.kcalUnit')}</span>
        </span>
        {caption && <span className={cn('text-body font-semibold', CAPTION_CLASS[result.status])}>{caption}</span>}
        <span className="text-body text-ink [overflow-wrap:anywhere]">
          {t('planEditor.nutrition.macros', {
            protein: Math.round(totals.protein),
            carbs: Math.round(totals.carbs),
            fat: Math.round(totals.fat),
          })}
        </span>
        <span className="truncate text-body text-muted-foreground">
          {t('planEditor.nutrition.fiber', { grams: Math.round(totals.fiber) })}
        </span>
      </div>
      <MacroBar totals={totals} />
    </div>
  );
}

const SHARE_ORDER: readonly { kind: MealKind; labelKey: string }[] = [
  { kind: MealKind.Breakfast, labelKey: 'breakfast' },
  { kind: MealKind.MorningSnack, labelKey: 'snack' },
  { kind: MealKind.Lunch, labelKey: 'lunch' },
  { kind: MealKind.Dinner, labelKey: 'dinner' },
  { kind: MealKind.AfternoonSnack, labelKey: 'secondSnack' },
];

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="flex items-center gap-2 text-body text-muted-foreground">
      <span className={cn('size-4 rounded-sm border', swatch)} aria-hidden="true" />
      {label}
    </span>
  );
}

interface Props {
  week: EditorWeek;
  targets: PlanTargets;
}

/** Read-only week grid that colours each meal by how its kcal compares with its share of the daily target. */
export default function NutritionView({ week, targets }: Props) {
  const { t } = useTranslation();
  const dailyKcalTarget = targets.kcal;
  const rows = weekRows(week);
  const dayByNumber = new Map(week.days.map((day) => [day.dayOfWeek, day]));

  return (
    <div className="flex flex-1 flex-col">
      <div className={WEEK_GRID_SCROLLER_CLASS}>
      <div
        role="group"
        aria-label={t('planEditor.nutrition.label')}
        className={cn(WEEK_GRID_CLASS, 'flex-1')}
        style={weekGridRows(rows.length, WEEK_GRID_MIN_ROW_REM)}
      >
        <div className={GRID_CLASS}>
          <span className={STICKY_LABEL_CLASS} aria-hidden="true">
            &nbsp;
          </span>
          {DAY_ORDER.map((dayOfWeek) => (
            <DayHeader key={dayOfWeek} day={dayByNumber.get(dayOfWeek) ?? { dayOfWeek, meals: [] }} />
          ))}
        </div>
        <div className={cn(GRID_CLASS, 'items-stretch')}>
          <span className={cn(STICKY_LABEL_CLASS, 'self-center text-body font-semibold whitespace-nowrap text-muted-foreground')}>
            {t('planEditor.dayTotal')}
          </span>
          {DAY_ORDER.map((dayOfWeek) => (
            <DayTotalCell key={dayOfWeek} day={dayByNumber.get(dayOfWeek)} dayOfWeek={dayOfWeek} targets={targets} />
          ))}
        </div>
        {rows.map((row) => (
          <div key={row.index} className={cn(GRID_CLASS, 'items-stretch')}>
            <span className={cn(STICKY_LABEL_CLASS, 'self-center text-body font-semibold max-w-27 text-balance text-muted-foreground')}>
              {mealRowLabel(t, row)}
            </span>
            {DAY_ORDER.map((dayOfWeek) => (
              <NutritionCell
                key={dayOfWeek}
                meal={rowMeal(dayByNumber.get(dayOfWeek), row)}
                rowLabel={mealRowLabel(t, row)}
                dailyKcalTarget={dailyKcalTarget}
              />
            ))}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}

/**
 * The colour key under the Nutrition view. The Meals view renders it hidden, so both views leave the
 * grid the same height and the tiles keep their size when the display type is switched.
 */
export function NutritionLegend({ dailyKcalTarget, hidden }: { dailyKcalTarget: number | undefined; hidden: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      aria-hidden={hidden || undefined}
      className={cn('flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3', hidden && 'invisible')}
    >
      {dailyKcalTarget ? (
        <>
          <Legend swatch="border-transparent bg-success-soft" label={t('planEditor.nutrition.legendOn')} />
          <Legend swatch="border-transparent bg-training-soft" label={t('planEditor.nutrition.legendOver')} />
          <Legend swatch="border-line bg-card" label={t('planEditor.nutrition.legendUnder')} />
          <span className="ml-auto text-body text-muted-foreground">
            {t('planEditor.nutrition.shares', {
              shares: SHARE_ORDER.map(
                (share) => `${t(`planEditor.nutrition.share_${share.labelKey}`)} ${MEAL_SHARE_PERCENT[share.kind]} %`,
              ).join(' · '),
            })}
          </span>
        </>
      ) : (
        <span className="text-body text-muted-foreground">{t('planEditor.nutrition.noTarget')}</span>
      )}
    </div>
  );
}
