import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { TrainingSession, TrainingTemplateWeek } from '@/api/generated';
import TemplateAddWeekMenu from '@/components/training/templates/editor/TemplateAddWeekMenu';
import TemplateWeekRow, { WEEK_GRID_COLUMNS } from '@/components/training/templates/editor/TemplateWeekRow';
import type { DropHint } from '@/components/training/templates/editor/template-editor-drag';
import { DAYS_IN_WEEK, weekLoad } from '@/components/training/templates/editor/templateEditorModel';
import { cn } from '@/lib/utils';

interface Props {
  weeks: readonly TrainingTemplateWeek[];
  trainingDays: readonly number[];
  readOnly: boolean;
  selectedSessionId: string | null;
  /** The day library "+" adds to, if one is picked. */
  selectedDay: { weekNumber: number; dayOfWeek: number } | null;
  /** Where a placing drag would land, while one is over the grid. */
  dropHint?: DropHint | null;
  onOpenSession: (sessionId: string) => void;
  onAddSession: (weekNumber: number, dayOfWeek: number) => void;
  onSelectDay: (weekNumber: number, dayOfWeek: number) => void;
  /** Adds an empty week. */
  onAddWeek: () => void;
  onCopyLastWeek: () => void;
  onCopyWeekWithProgression: () => void;
  /** The "..." menu of one week. */
  renderWeekMenu?: (week: TrainingTemplateWeek) => ReactNode;
  /** The body of the popover of a session tile; it opens beside the tile that is `selectedSessionId`. */
  renderSessionPopover?: (session: TrainingSession, weekNumber: number, dayOfWeek: number) => ReactNode;
  onCloseSession?: () => void;
}

/** The Program view: a header of weekdays and Load, one row per week, and "+ Add week" at the bottom. */
export default function TemplateProgramGrid({
  weeks,
  trainingDays,
  readOnly,
  selectedSessionId,
  selectedDay,
  dropHint,
  onOpenSession,
  onAddSession,
  onSelectDay,
  onAddWeek,
  onCopyLastWeek,
  onCopyWeekWithProgression,
  renderWeekMenu,
  renderSessionPopover,
  onCloseSession,
}: Props) {
  const { t } = useTranslation();
  const maxLoad = weeks.reduce((highest, week) => Math.max(highest, weekLoad(week)), 0);

  return (
    <div role="table" aria-label={t('trainingTemplates.editor.program.label')} className="flex min-w-[50rem] flex-col">
      <div role="row" className={cn('grid gap-x-2.5 border-x border-transparent px-2.5 pb-2 text-center text-copy font-bold text-ink', WEEK_GRID_COLUMNS)}>
        <span />
        {Array.from({ length: DAYS_IN_WEEK }, (_, index) => (
          <span key={index} role="columnheader">
            {t(`trainingTemplates.editor.days.${index + 1}`)}
          </span>
        ))}
        <span role="columnheader" className="text-right">
          {t('trainingTemplates.editor.program.loadHeader')}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        {weeks.map((week) => (
          <TemplateWeekRow
            key={week.weekNumber}
            week={week}
            trainingDays={trainingDays}
            readOnly={readOnly}
            maxLoad={maxLoad}
            selectedSessionId={selectedSessionId}
            selectedDay={selectedDay}
            dropHint={dropHint}
            onOpenSession={onOpenSession}
            onAddSession={onAddSession}
            onSelectDay={onSelectDay}
            menu={renderWeekMenu?.(week)}
            renderSessionPopover={renderSessionPopover}
            onCloseSession={onCloseSession}
          />
        ))}
      </div>
      {!readOnly && (
        <TemplateAddWeekMenu
          weekNumber={weeks.length + 1}
          onCopyLast={onCopyLastWeek}
          onCopyWithProgression={onCopyWeekWithProgression}
          onEmpty={onAddWeek}
        >
          <button
            type="button"
            className="mt-2 flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line text-copy font-bold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('trainingTemplates.editor.program.addWeek')}
          </button>
        </TemplateAddWeekMenu>
      )}
    </div>
  );
}
