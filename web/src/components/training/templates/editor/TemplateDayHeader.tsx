import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { TrainingTemplateWeek } from '@/api/generated';
import DayNavigator from '@/components/plan-editor/DayNavigator';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { StatusChip, WeekStateLabel } from '@/components/training/plan-editor/PlanMarks';
import { DAYS_IN_WEEK, dayOf } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  weeks: readonly TrainingTemplateWeek[];
  weekNumber: number;
  dayOfWeek: number;
  readOnly: boolean;
  onGo: (weekNumber: number, dayOfWeek: number) => void;
  onAddWeek: () => void;
}

/** The Day view's header: week title with previous / next and a dot per week, "+" for a new week, and the Mon-Sun pills. */
export default function TemplateDayHeader({ weeks, weekNumber, dayOfWeek, readOnly, onGo, onAddWeek }: Props) {
  const { t } = useTranslation();
  const { renderWeekMeta, decor } = usePlanEditorHost();
  const status = decor?.week(weekNumber);
  const weekIndex = Math.max(
    0,
    weeks.findIndex((week) => week.weekNumber === weekNumber),
  );
  const week = weeks[weekIndex];

  function changeWeek(delta: -1 | 1) {
    const target = weeks[weekIndex + delta];
    if (target) {
      onGo(target.weekNumber ?? 1, dayOfWeek);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex items-center gap-2.5">
        <DayNavigator weekIndex={weekIndex} weekCount={weeks.length} onWeekChange={changeWeek} />
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="shrink-0 rounded-full border-dashed text-muted-foreground"
            aria-label={t('trainingTemplates.editor.program.addWeek')}
            title={t('trainingTemplates.editor.program.addWeek')}
            onClick={onAddWeek}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        )}
        {status && <WeekStateLabel published={status.published} label={status.label} />}
        {renderWeekMeta && <div className="text-meta text-muted-foreground">{renderWeekMeta(weekNumber)}</div>}
      </div>
      <div role="tablist" aria-label={t('trainingTemplates.editor.dayView.weekdays')} className="flex flex-wrap gap-2">
        {Array.from({ length: DAYS_IN_WEEK }, (_, index) => index + 1).map((day) => {
          const active = day === dayOfWeek;
          const hasSessions = ((week && dayOf(week, day)?.sessions) || []).length > 0;
          const mark = decor?.day(weekNumber, day);
          const today = decor?.today(weekNumber, day);
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={active}
              data-has-sessions={hasSessions ? 'true' : undefined}
              onClick={() => onGo(weekNumber, day)}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center gap-2 rounded-full border px-2.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
              )}
            >
              {t(`trainingTemplates.editor.days.${day}`)}
              {today && <span>· {today}</span>}
              {mark ? (
                <StatusChip status={mark.status} label={mark.label} />
              ) : (
                hasSessions && <span className="size-1.75 rounded-full bg-training" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
