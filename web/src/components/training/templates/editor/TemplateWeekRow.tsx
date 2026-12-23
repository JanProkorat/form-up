import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers';
import { useDragOperation, useDraggable, useDroppable } from '@dnd-kit/react';
import { GripVertical, Lock, Minus, MoreHorizontal, Moon, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import type { MuscleGroup, TrainingDay, TrainingSession, TrainingTemplateWeek } from '@/api/generated';
import { DarkPill, WeekStatusDot } from '@/components/training/plan-editor/PlanMarks';
import { DayNote, WeekNoteStrip } from '@/components/training/templates/editor/TemplateNotes';
import TemplateSessionChip from '@/components/training/templates/editor/TemplateSessionChip';
import TemplateTimeFigure from '@/components/training/templates/editor/TemplateTimeFigure';
import { DROP_HINT_BASE, DROP_HINT_ON } from '@/components/training/templates/editor/dropHintStyle';
import { DAY_ACCEPTS, WEEK_DRAG, dayCellKey, dayDropId, readChipDrag, type DropHint } from '@/components/training/templates/editor/template-editor-drag';
import { dayEmptyFlipKey, dayNoteFlipKey, weekLoad, weekSessionCount } from '@/components/training/templates/editor/templateEditorModel';
import { useWeekGridColumns } from '@/components/training/templates/editor/useWeekGridColumns';
import { isSessionLocked, usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { cn } from '@/lib/utils';

/** Minutes as "45 min", "1 h" or "1 h 20 min". */
function useFormatMinutes() {
  const { t } = useTranslation();
  return (total: number) => {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    if (hours === 0) return t('trainingTemplates.editor.program.duration.minutes', { minutes });
    if (minutes === 0) return t('trainingTemplates.editor.program.duration.hours', { hours });
    return t('trainingTemplates.editor.program.duration.hoursMinutes', { hours, minutes });
  };
}

/** The week's minutes against the week before, short on screen ("+3 min") with the full sentence as hint and for screen readers. */
function WeekChange({ weekNumber, load, previousLoad }: { weekNumber: number; load: number; previousLoad: number | undefined }) {
  const { t } = useTranslation();
  const formatMinutes = useFormatMinutes();
  const previous = weekNumber - 1;
  if (previousLoad === undefined) {
    return <span className="truncate text-meta text-muted-foreground">{t('trainingTemplates.editor.program.change.first')}</span>;
  }
  const delta = load - previousLoad;
  const minutes = formatMinutes(Math.abs(delta));
  const full =
    delta > 0
      ? t('trainingTemplates.editor.program.change.up', { minutes, week: previous })
      : delta < 0
        ? t('trainingTemplates.editor.program.change.down', { minutes, week: previous })
        : t('trainingTemplates.editor.program.change.same', { week: previous });
  const short =
    delta > 0
      ? t('trainingTemplates.editor.program.change.upShort', { minutes })
      : delta < 0
        ? t('trainingTemplates.editor.program.change.downShort', { minutes })
        : t('trainingTemplates.editor.program.change.sameShort');
  const Icon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  return (
    <span
      title={full}
      // relative: keeps the absolute sr-only sentence inside the row, not placed against the page.
      className={cn('relative flex min-w-0 items-center gap-1 text-meta', delta > 0 ? 'text-success-ink' : 'text-muted-foreground')}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span aria-hidden="true" className="truncate">{short}</span>
      <span className="sr-only">{full}</span>
    </span>
  );
}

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
  /** Changes this day's note; without it the note is only shown. */
  onNoteChange?: (note: string) => void;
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
  onNoteChange,
}: DayCellProps) {
  const { t } = useTranslation();
  const { locks, decor } = usePlanEditorHost();
  const dayOfWeek = day.dayOfWeek ?? 0;
  const todayLabel = decor?.today(weekNumber, dayOfWeek);
  // A locked day takes nothing new; its notes and sessions can only be looked at.
  const locked = Boolean(locks.day?.(weekNumber, dayOfWeek));
  const closed = readOnly || locked;
  const sessions = day.sessions ?? [];
  const { ref, isDropTarget } = useDroppable({ id: dayDropId(weekNumber, dayOfWeek), accept: DAY_ACCEPTS, disabled: closed });
  const dayName = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  const conflict = decor?.dayConflict?.(weekNumber, dayOfWeek);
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
      data-conflict={conflict ? '' : undefined}
      className={cn(
        'group/day relative flex min-h-14 min-w-0 flex-col gap-1.5 rounded-xl',
        DROP_HINT_BASE,
        daySelected && 'bg-training-soft outline-solid outline-training',
        (isDropTarget || hinted || columnHinted) && DROP_HINT_ON,
        conflict && 'outline-2 outline-destructive outline-solid',
      )}
    >
      {conflict?.mark && <span className="absolute -top-1.5 -right-1.5 z-20 flex">{conflict.mark}</span>}
      {/* The empty area of the cell selects the day; chips and "+" sit above it. */}
      {!closed && (
        <button
          type="button"
          aria-pressed={daySelected}
          aria-label={t('trainingTemplates.editor.program.selectDay', { week: weekNumber, day: dayName })}
          title={t('trainingTemplates.editor.program.selectDayHint')}
          onClick={() => onSelectDay(weekNumber, dayOfWeek)}
          className="absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      )}
      {todayLabel && (
        <span className="pointer-events-none flex justify-center">
          <DarkPill>{todayLabel}</DarkPill>
        </span>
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
            readOnly={readOnly || isSessionLocked(locks, session.sessionId, weekNumber, dayOfWeek)}
            onOpen={onOpenSession}
            popover={renderSessionPopover?.(session, weekNumber, dayOfWeek)}
            onClosePopover={onCloseSession}
            bodyParts={bodyParts}
          />
          {decor?.session(session.sessionId ?? '').conflict && (
            <span className="absolute -top-1.5 -right-1.5 z-20 flex">{decor.session(session.sessionId ?? '').conflict}</span>
          )}
        </div>
        );
      })}
      {sessions.length === 0 &&
        (rest ? (
          <div
            data-flip-key={dayEmptyFlipKey(weekNumber, dayOfWeek)}
            className="pointer-events-none flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-body text-muted-foreground">
            {locked ? (
              <Lock role="img" aria-label={t('clientTrainingEditor.status.locked')} className="size-3.5" />
            ) : (
              <Moon className="size-3.5" aria-hidden="true" />
            )}
            {t('trainingTemplates.editor.program.rest')}
          </div>
        ) : closed ? (
          // A client plan leaves a day it can't add to empty.
          <div className={cn('flex-1 rounded-xl', !decor && (tinted ? 'bg-card' : 'bg-muted/50'))} />
        ) : (
          <div data-flip-key={dayEmptyFlipKey(weekNumber, dayOfWeek)} className="pointer-events-none flex flex-1 items-center justify-center">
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
      {/* With a note this is a line at the bottom; without, an absolutely placed hover button that takes no room. */}
      {(day.note || (!closed && onNoteChange)) && (
        <DayNote
          weekNumber={weekNumber}
          dayName={dayName}
          note={day.note ?? undefined}
          flipKey={dayNoteFlipKey(weekNumber, dayOfWeek)}
          readOnly={closed || !onNoteChange}
          onChange={(note) => onNoteChange?.(note)}
        />
      )}
    </div>
  );
}

interface Props {
  week: TrainingTemplateWeek;
  trainingDays: readonly number[];
  readOnly: boolean;
  /** Minutes of the week before; undefined for the first week. */
  previousLoad?: number;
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
  /** Changes the week's note; without it notes are only shown. */
  onWeekNoteChange?: (note: string) => void;
  /** Changes a day's note in this week. */
  onDayNoteChange?: (dayOfWeek: number, note: string) => void;
  /** The week menu asked for the note: the strip shows (even empty) and takes focus. */
  weekNoteEditing?: boolean;
  /** The strip lost focus. */
  onWeekNoteDone?: () => void;
}

/** One week of the Program grid: handle, title and menu; the week's time, its change and session count; seven day cells. */
export default function TemplateWeekRow({
  week,
  trainingDays,
  readOnly,
  previousLoad,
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
  onWeekNoteChange,
  onDayNoteChange,
  weekNoteEditing = false,
  onWeekNoteDone,
}: Props) {
  const { t } = useTranslation();
  const { renderWeekMeta, renderWeekAction, decor } = usePlanEditorHost();
  const gridColumns = useWeekGridColumns();
  const weekNumber = week.weekNumber ?? 0;
  const status = decor?.week(weekNumber);
  const weekNote = week.note ?? undefined;
  const count = weekSessionCount(week);
  const load = weekLoad(week);
  const tinted = weekNumber % 2 === 0;
  // A closed client plan has no grip, no menu and nothing to drag.
  const closedPlan = readOnly && decor !== undefined;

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
      ref={closedPlan ? undefined : dragRef}
      role="row"
      data-testid={`week-${weekNumber}`}
      data-week-row={weekNumber}
      data-drop-hint={weekHinted ? '' : undefined}
      className={cn(
        'grid items-stretch gap-x-2.5 rounded-xl border border-line px-2.5 py-2',
        gridColumns,
        DROP_HINT_BASE,
        tinted ? 'bg-muted' : 'bg-card',
        weekHinted && DROP_HINT_ON,
        isDragging && 'opacity-50',
      )}
    >
      <div
        // Dark muted is close to the line colour; raised-line equals line in light and is stronger in dark.
        className={cn('flex min-w-0 flex-col gap-0.5 border-r pr-1 pt-1', tinted ? 'border-raised-line' : 'border-line')}
      >
        {/* Handle, title and the "..." menu share one line, so the menu stays put however long the stats run. */}
        <div className={cn('flex min-w-0 items-center', status ? 'gap-0.5' : 'gap-1')}>
          {!closedPlan && (
            <div
              ref={handleRef}
              data-testid="week-grip"
              aria-label={readOnly ? undefined : t('trainingTemplates.editor.weekOps.drag', { number: weekNumber })}
              className={cn('shrink-0', !readOnly && 'cursor-grab active:cursor-grabbing')}
            >
              <GripVertical className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
          )}
          {status && <WeekStatusDot published={status.published} label={status.label} />}
          <span className={cn('min-w-0 flex-1 truncate text-copy font-bold text-ink', status && 'pl-0.5 tracking-tight')}>{t('trainingTemplates.editor.program.week', { number: weekNumber })}</span>
          {!closedPlan && (
            <div className="shrink-0">
              {menu ?? <MoreHorizontal data-testid="week-menu-placeholder" className="size-4 text-muted-foreground" aria-hidden="true" />}
            </div>
          )}
        </div>
        {/* The stats line up under the title, past the handle (size-3.5 + gap-1). */}
        <div className={cn('flex min-w-0 flex-col', !closedPlan && 'pl-4.5')}>
          {renderWeekMeta && <div className="truncate text-meta text-muted-foreground">{renderWeekMeta(weekNumber)}</div>}
          {status?.currentLabel && (
            <span className="mt-1 flex">
              <DarkPill>{status.currentLabel}</DarkPill>
            </span>
          )}
          {load > 0 && <TemplateTimeFigure total={load} testId={`load-${weekNumber}`} className="mt-1" />}
          {load > 0 && <WeekChange weekNumber={weekNumber} load={load} previousLoad={previousLoad} />}
          <span className={cn('truncate text-meta text-muted-foreground', load > 0 && 'mt-1.5')}>
            {t('trainingTemplates.editor.program.sessions', { count })}
          </span>
          {renderWeekAction?.(weekNumber)}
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
          onNoteChange={onDayNoteChange ? (note) => onDayNoteChange(day.dayOfWeek ?? 0, note) : undefined}
        />
      ))}
      {(weekNote || weekNoteEditing) && (
        <WeekNoteStrip
          weekNumber={weekNumber}
          note={weekNote}
          readOnly={readOnly || !onWeekNoteChange}
          focus={weekNoteEditing}
          onChange={(note) => onWeekNoteChange?.(note)}
          onBlur={() => onWeekNoteDone?.()}
        />
      )}
    </div>
  );
}
