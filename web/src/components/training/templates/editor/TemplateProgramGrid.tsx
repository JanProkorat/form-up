import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { MuscleGroup, TrainingSession, TrainingTemplateWeek } from '@/api/generated';
import TemplateAddWeekMenu from '@/components/training/templates/editor/TemplateAddWeekMenu';
import { WeekdayNoteButton } from '@/components/training/templates/editor/TemplateNotes';
import TemplateWeekRow from '@/components/training/templates/editor/TemplateWeekRow';
import { useWeekGridColumns } from '@/components/training/templates/editor/useWeekGridColumns';
import { DROP_HINT_BASE, DROP_HINT_ON } from '@/components/training/templates/editor/dropHintStyle';
import { RestrictToHorizontalAxis } from '@dnd-kit/abstract/modifiers';
import { useDraggable } from '@dnd-kit/react';
import { DAY_COLUMN_DRAG, type DropHint } from '@/components/training/templates/editor/template-editor-drag';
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
  /** The weekday a header drag would copy onto; its header and its cell in every week light up. */
  columnHint?: number | null;
  /** The week a week drag would copy onto; its row lights up. */
  weekHint?: number | null;
  /** The insertion line of a weekday or week move: its offset in px from the grid's left (weekdays) or top (weeks). */
  moveLine?: { axis: 'day' | 'week'; offset: number } | null;
  onOpenSession: (sessionId: string) => void;
  onAddSession: (weekNumber: number, dayOfWeek: number) => void;
  onSelectDay: (weekNumber: number, dayOfWeek: number) => void;
  /** Adds an empty week. */
  onAddWeek: () => void;
  onCopyLastWeek: () => void;
  onCopyWeekWithProgression: () => void;
  /** Why the week guard refuses copying the last week, if it does. */
  copyLastBlocked?: () => string | undefined;
  /** The "..." menu of one week. */
  renderWeekMenu?: (week: TrainingTemplateWeek) => ReactNode;
  /** The body of the popover of a session tile; it opens beside the tile that is `selectedSessionId`. */
  renderSessionPopover?: (session: TrainingSession, weekNumber: number, dayOfWeek: number) => ReactNode;
  onCloseSession?: () => void;
  /** Main muscles per exercise external id, for the session tiles. */
  bodyParts?: Record<string, MuscleGroup[]>;
  /** Week and day note edits; without them notes are only shown. */
  notes?: GridNotes;
}

/** How the grid edits notes. */
export interface GridNotes {
  onWeekNote: (weekNumber: number, note: string) => void;
  onDayNote: (weekNumber: number, dayOfWeek: number, note: string) => void;
  /** Puts a note on a weekday in every week. */
  onWeekdayNote: (dayOfWeek: number, note: string) => void;
  /** The week whose note strip the week menu just opened. */
  editingWeek: number | null;
  onWeekNoteDone: () => void;
}

interface HeaderProps {
  dayOfWeek: number;
  readOnly: boolean;
  /** A weekday header is held over this one. */
  hinted: boolean;
  weeks: readonly TrainingTemplateWeek[];
  onWeekdayNote?: (dayOfWeek: number, note: string) => void;
}

/**
 * A weekday header: drag it onto another weekday to copy it in every week, or between two weekdays to move it. The
 * editor tells which from the pointer, measured against `data-day-header`.
 */
function DayColumnHeader({ dayOfWeek, readOnly, hinted, weeks, onWeekdayNote }: HeaderProps) {
  const { t } = useTranslation();
  const name = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  const { ref: dragRef, isDragging } = useDraggable({
    id: `template-day-column:${dayOfWeek}`,
    type: DAY_COLUMN_DRAG,
    data: { kind: 'day-column', dayOfWeek },
    disabled: readOnly,
    // A weekday header only moves left or right, along the header row.
    modifiers: [RestrictToHorizontalAxis],
  });

  return (
    <span
      role="columnheader"
      data-day-header={dayOfWeek}
      data-testid={`day-header-${dayOfWeek}`}
      data-drop-hint={hinted ? '' : undefined}
      className={cn('rounded-lg', DROP_HINT_BASE, hinted && DROP_HINT_ON, isDragging && 'opacity-50')}
    >
      {readOnly ? (
        name
      ) : (
        // The note button sits beside the drag area, so pressing it never starts a weekday drag.
        <span className="flex items-center justify-center gap-0.5">
          <span
            ref={dragRef}
            role="button"
            tabIndex={0}
            aria-label={t('trainingTemplates.editor.copyDrop.columnDrag', { day: name })}
            className="block cursor-grab rounded-lg px-1 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          >
            {name}
          </span>
          {onWeekdayNote && (
            <WeekdayNoteButton dayOfWeek={dayOfWeek} dayName={name} weeks={weeks} onApply={(note) => onWeekdayNote(dayOfWeek, note)} />
          )}
        </span>
      )}
    </span>
  );
}

/** The Program view: a header of weekdays, one row per week, and "+ Add week" at the bottom. */
export default function TemplateProgramGrid({
  weeks,
  trainingDays,
  readOnly,
  selectedSessionId,
  selectedDay,
  dropHint,
  columnHint,
  weekHint,
  moveLine,
  onOpenSession,
  onAddSession,
  onSelectDay,
  onAddWeek,
  onCopyLastWeek,
  onCopyWeekWithProgression,
  copyLastBlocked,
  renderWeekMenu,
  renderSessionPopover,
  onCloseSession,
  bodyParts,
  notes,
}: Props) {
  const { t } = useTranslation();
  const gridColumns = useWeekGridColumns();
  // The line stays on the page once shown, so it fades out where it was and glides to the next gap.
  const [lastLine, setLastLine] = useState(moveLine);
  if (moveLine && moveLine !== lastLine) {
    setLastLine(moveLine);
  }
  const line = moveLine ?? lastLine;

  return (
    <div role="table" data-program-grid="" aria-label={t('trainingTemplates.editor.program.label')} className="relative flex min-w-[50rem] flex-col">
      {line && (
        <span
          // Only a shown line carries its test id: a faded one is still on the page.
          data-testid={moveLine ? (moveLine.axis === 'day' ? 'move-line-column' : 'move-line-week') : undefined}
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute z-20 rounded-full bg-training transition-[opacity,left,top] duration-150 ease-out motion-reduce:transition-none',
            line.axis === 'day' ? 'inset-y-0 w-0.5 -translate-x-1/2' : 'inset-x-0 h-0.5 -translate-y-1/2',
            !moveLine && 'opacity-0',
          )}
          // The line sits at a measured gap between columns or rows, so its offset is a runtime value.
          style={line.axis === 'day' ? { left: line.offset } : { top: line.offset }}
        />
      )}
      <div role="row" className={cn('grid gap-x-2.5 border-x border-transparent px-2.5 pb-2 text-center text-copy font-bold text-ink', gridColumns)}>
        <span />
        {Array.from({ length: DAYS_IN_WEEK }, (_, index) => (
          <DayColumnHeader
            key={index}
            dayOfWeek={index + 1}
            readOnly={readOnly}
            hinted={columnHint === index + 1}
            weeks={weeks}
            onWeekdayNote={notes?.onWeekdayNote}
          />
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        {weeks.map((week, index) => (
          <TemplateWeekRow
            key={week.weekNumber}
            week={week}
            trainingDays={trainingDays}
            readOnly={readOnly}
            previousLoad={index > 0 ? weekLoad(weeks[index - 1]!) : undefined}
            selectedSessionId={selectedSessionId}
            selectedDay={selectedDay}
            dropHint={dropHint}
            columnHint={columnHint}
            weekHinted={weekHint === week.weekNumber}
            onOpenSession={onOpenSession}
            onAddSession={onAddSession}
            onSelectDay={onSelectDay}
            menu={renderWeekMenu?.(week)}
            renderSessionPopover={renderSessionPopover}
            onCloseSession={onCloseSession}
            bodyParts={bodyParts}
            onWeekNoteChange={notes ? (note) => notes.onWeekNote(week.weekNumber ?? 0, note) : undefined}
            onDayNoteChange={notes ? (dayOfWeek, note) => notes.onDayNote(week.weekNumber ?? 0, dayOfWeek, note) : undefined}
            weekNoteEditing={notes?.editingWeek === week.weekNumber}
            onWeekNoteDone={notes?.onWeekNoteDone}
          />
        ))}
      </div>
      {!readOnly && (
        <TemplateAddWeekMenu
          weekNumber={weeks.length + 1}
          onCopyLast={onCopyLastWeek}
          onCopyWithProgression={onCopyWeekWithProgression}
          onEmpty={onAddWeek}
          copyBlocked={copyLastBlocked}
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
