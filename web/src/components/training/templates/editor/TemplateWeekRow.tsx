import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers';
import { useDragOperation, useDraggable, useDroppable } from '@dnd-kit/react';
import { GripVertical, MoreHorizontal, Moon, Plus } from 'lucide-react';
import type { MuscleGroup, TrainingDay, TrainingSession, TrainingTemplateWeek } from '@/api/generated';
import TemplateSessionChip from '@/components/training/templates/editor/TemplateSessionChip';
import { DROP_HINT_BASE, DROP_HINT_ON } from '@/components/training/templates/editor/dropHintStyle';
import { DAY_ACCEPTS, WEEK_ACCEPTS, WEEK_DRAG, dayCellKey, dayDropId, readChipDrag, weekDropId, type DropHint } from '@/components/training/templates/editor/template-editor-drag';
import { weekLoad, weekSessionCount } from '@/components/training/templates/editor/templateEditorModel';
import { cn } from '@/lib/utils';

/** One column template for the header and every week row, so the columns line up. */
export const WEEK_GRID_COLUMNS = 'grid-cols-[7rem_repeat(7,minmax(5rem,1fr))_3.75rem]';

interface DayCellProps {
  weekNumber: number;
  day: TrainingDay;
  /** The template does not train on this weekday: an empty day reads as rest. */
  rest: boolean;
  readOnly: boolean;
  /** The week card is tinted (bg-muted), so muted fills inside it switch to bg-card to stay visible. */
  tinted: boolean;
  selectedSessionId: string | null;
  /** This day is the one library "+" adds to. */
  daySelected: boolean;
  /** Insertion index of a placing drag over this day (not counting a dragged chip), or null. */
  dropIndex: number | null;
  /** A weekday header drag is held over this weekday's column. */
  columnHinted: boolean;
  onOpenSession: (sessionId: string) => void;
  onAddSession: (weekNumber: number, dayOfWeek: number) => void;
  onSelectDay: (weekNumber: number, dayOfWeek: number) => void;
  renderSessionPopover?: (session: TrainingSession, weekNumber: number, dayOfWeek: number) => ReactNode;
  onCloseSession?: () => void;
  bodyParts?: Record<string, MuscleGroup[]>;
}

function DayCell({
  weekNumber,
  day,
  rest,
  readOnly,
  tinted,
  selectedSessionId,
  daySelected,
  dropIndex,
  columnHinted,
  onOpenSession,
  onAddSession,
  onSelectDay,
  renderSessionPopover,
  onCloseSession,
  bodyParts,
}: DayCellProps) {
  const { t } = useTranslation();
  const dayOfWeek = day.dayOfWeek ?? 0;
  const sessions = day.sessions ?? [];
  const { ref, isDropTarget } = useDroppable({ id: dayDropId(weekNumber, dayOfWeek), accept: DAY_ACCEPTS, disabled: readOnly });
  const dayName = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  const { source } = useDragOperation();
  const draggedId = readChipDrag(source?.data)?.sessionId;
  const hinted = dropIndex !== null;
  // The index does not count a dragged chip, so the line sits among the other chips.
  const others = sessions.filter((session) => session.sessionId !== draggedId);

  return (
    <div
      ref={ref}
      data-testid={`day-${weekNumber}-${dayOfWeek}`}
      data-day-cell={dayCellKey(weekNumber, dayOfWeek)}
      data-drop-hint={isDropTarget || hinted || columnHinted ? '' : undefined}
      className={cn(
        'relative flex min-h-14 min-w-0 flex-col gap-1.5 rounded-xl',
        DROP_HINT_BASE,
        daySelected && 'bg-training-soft outline-solid outline-training',
        (isDropTarget || hinted || columnHinted) && DROP_HINT_ON,
      )}
    >
      {/* The empty area of the cell selects the day; chips and "+" sit above it. */}
      {!readOnly && (
        <button
          type="button"
          aria-pressed={daySelected}
          aria-label={t('trainingTemplates.editor.program.selectDay', { week: weekNumber, day: dayName })}
          title={t('trainingTemplates.editor.program.selectDayHint')}
          onClick={() => onSelectDay(weekNumber, dayOfWeek)}
          className="absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      )}
      {sessions.map((session) => {
        const position = others.indexOf(session);
        const lineBefore = dropIndex !== null && position !== -1 && position === dropIndex;
        const lineAfter = dropIndex !== null && position !== -1 && position === others.length - 1 && dropIndex >= others.length;
        return (
        <div key={session.sessionId} data-chip-slot="" data-session-id={session.sessionId} data-flip-key={session.sessionId} className="relative">
          {(lineBefore || lineAfter) && (
            <span
              data-testid="drop-insertion-line"
              aria-hidden="true"
              className={cn('pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-training', lineBefore ? '-top-1' : '-bottom-1')}
            />
          )}
          <TemplateSessionChip
            session={session}
            selected={session.sessionId === selectedSessionId}
            readOnly={readOnly}
            onOpen={onOpenSession}
            popover={renderSessionPopover?.(session, weekNumber, dayOfWeek)}
            onClosePopover={onCloseSession}
            bodyParts={bodyParts}
          />
        </div>
        );
      })}
      {sessions.length === 0 &&
        (rest ? (
          <div className="pointer-events-none flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-body text-muted-foreground">
            <Moon className="size-3.5" aria-hidden="true" />
            {t('trainingTemplates.editor.program.rest')}
          </div>
        ) : readOnly ? (
          <div className={cn('flex-1 rounded-xl', tinted ? 'bg-card' : 'bg-muted/50')} />
        ) : (
          <div className="pointer-events-none flex flex-1 items-center justify-center">
            <button
              type="button"
              aria-label={t('trainingTemplates.editor.program.addSession', { week: weekNumber, day: dayName })}
              title={t('trainingTemplates.editor.program.addSessionHint')}
              onClick={() => onAddSession(weekNumber, dayOfWeek)}
              className={cn(
                'pointer-events-auto relative flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-line hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50',
                tinted ? 'bg-card' : 'bg-muted',
              )}
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
    </div>
  );
}

interface Props {
  week: TrainingTemplateWeek;
  trainingDays: readonly number[];
  readOnly: boolean;
  /** The biggest weekly load in the template: the bar's full width. */
  maxLoad: number;
  selectedSessionId: string | null;
  /** The day library "+" adds to, if one is picked. */
  selectedDay: { weekNumber: number; dayOfWeek: number } | null;
  /** Where a placing drag would land, if it is over this week. */
  dropHint?: DropHint | null;
  /** The weekday a header drag would land on, if any. */
  columnHint?: number | null;
  /** A week drag is held onto this week: it would copy here. */
  weekHinted?: boolean;
  onOpenSession: (sessionId: string) => void;
  onAddSession: (weekNumber: number, dayOfWeek: number) => void;
  onSelectDay: (weekNumber: number, dayOfWeek: number) => void;
  /** The "..." menu of the week; #2564 supplies it. Without one the row shows the inert button of the board. */
  menu?: ReactNode;
  renderSessionPopover?: (session: TrainingSession, weekNumber: number, dayOfWeek: number) => ReactNode;
  onCloseSession?: () => void;
  /** Main muscles per exercise external id, for the session tiles. */
  bodyParts?: Record<string, MuscleGroup[]>;
}

/** One week of the Program grid: handle, title and session count, seven day cells and the week's load. */
export default function TemplateWeekRow({
  week,
  trainingDays,
  readOnly,
  maxLoad,
  selectedSessionId,
  selectedDay,
  dropHint,
  columnHint,
  weekHinted = false,
  onOpenSession,
  onAddSession,
  onSelectDay,
  menu,
  renderSessionPopover,
  onCloseSession,
  bodyParts,
}: Props) {
  const { t } = useTranslation();
  const weekNumber = week.weekNumber ?? 0;
  const count = weekSessionCount(week);
  const load = weekLoad(week);
  const tinted = weekNumber % 2 === 0;

  const { ref: dropRef, isDropTarget } = useDroppable({ id: weekDropId(weekNumber), accept: WEEK_ACCEPTS, disabled: readOnly });
  const {
    ref: dragRef,
    handleRef,
    isDragging,
  } = useDraggable({
    id: `template-week-drag:${weekNumber}`,
    type: WEEK_DRAG,
    data: { kind: 'week', weekNumber },
    disabled: readOnly,
    // A week only moves up or down: a row that also follows the pointer sideways covers the labels beside it.
    modifiers: [RestrictToVerticalAxis],
  });

  return (
    <div
      ref={(node) => {
        dropRef(node);
        dragRef(node);
      }}
      role="row"
      data-testid={`week-${weekNumber}`}
      data-week-row={weekNumber}
      data-drop-hint={isDropTarget || weekHinted ? '' : undefined}
      className={cn(
        'grid items-stretch gap-x-2.5 rounded-xl border border-line px-2.5 py-2',
        WEEK_GRID_COLUMNS,
        DROP_HINT_BASE,
        tinted ? 'bg-muted' : 'bg-card',
        (isDropTarget || weekHinted) && DROP_HINT_ON,
        isDragging && 'opacity-50',
      )}
    >
      <div
        // Dark muted is close to the line colour; raised-line equals line in light and is stronger in dark.
        className={cn('flex min-w-0 items-start gap-1 border-r pr-2 pt-1', tinted ? 'border-raised-line' : 'border-line')}
        title={readOnly ? undefined : t('trainingTemplates.editor.weekOps.gridHint')}>
        <div
          ref={handleRef}
          aria-label={readOnly ? undefined : t('trainingTemplates.editor.weekOps.drag', { number: weekNumber })}
          className={cn('mt-0.5 shrink-0', !readOnly && 'cursor-grab active:cursor-grabbing')}
        >
          <GripVertical className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-copy font-bold text-ink">{t('trainingTemplates.editor.program.week', { number: weekNumber })}</span>
          <span className="text-meta text-muted-foreground">{t('trainingTemplates.editor.program.sessions', { count })}</span>
          {menu ?? <MoreHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />}
        </div>
      </div>
      {(week.days ?? []).map((day) => (
        <DayCell
          key={day.dayOfWeek}
          weekNumber={weekNumber}
          day={day}
          rest={trainingDays.length > 0 && !trainingDays.includes(day.dayOfWeek ?? 0)}
          readOnly={readOnly}
          tinted={tinted}
          selectedSessionId={selectedSessionId}
          daySelected={selectedDay?.weekNumber === weekNumber && selectedDay.dayOfWeek === day.dayOfWeek}
          columnHinted={columnHint === day.dayOfWeek}
          dropIndex={dropHint?.weekNumber === weekNumber && dropHint.dayOfWeek === day.dayOfWeek ? dropHint.index : null}
          onOpenSession={onOpenSession}
          onAddSession={onAddSession}
          onSelectDay={onSelectDay}
          renderSessionPopover={renderSessionPopover}
          onCloseSession={onCloseSession}
          bodyParts={bodyParts}
        />
      ))}
      <div className="flex flex-col items-end gap-1 pt-1">
        {load > 0 && (
          <>
            <span data-testid={`load-${weekNumber}`} className="text-copy font-bold text-ink">
              {t('trainingTemplates.editor.program.load', { count: load })}
            </span>
            <span className={cn('h-1.5 w-full overflow-hidden rounded-full', tinted ? 'bg-card' : 'bg-muted')} aria-hidden="true">
              <span className="block h-full rounded-full bg-training" style={{ width: `${maxLoad > 0 ? Math.round((load / maxLoad) * 100) : 0}%` }} />
            </span>
          </>
        )}
      </div>
    </div>
  );
}
