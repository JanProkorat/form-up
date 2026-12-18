import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable, useDroppable } from '@dnd-kit/react';
import { GripVertical, Repeat2, Timer, Trash2 } from 'lucide-react';
import type { TrainingSession } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { useSessionBodyParts } from '@/components/training/sessions/editor/useSessionBodyParts';
import TemplateCopyWeeksDialog from '@/components/training/templates/editor/TemplateCopyWeeksDialog';
import { OpenSessionBody } from '@/components/training/templates/editor/TemplateSessionBody';
import { CHIP_ACCEPTS, CHIP_DRAG, chipDropId } from '@/components/training/templates/editor/template-editor-drag';
import type { SessionActionsRegistry } from '@/components/training/templates/editor/template-session-drag';
import { sessionMinutes } from '@/components/training/templates/editor/templateEditorModel';
import { draftFromSession } from '@/components/training/templates/editor/templateSessionAdapter';
import type { TemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { useTemplateSessionActions } from '@/components/training/templates/editor/useTemplateSessionActions';
import { LIBRARY_DRAG, LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { cn } from '@/lib/utils';

const NO_COPIES: never[] = [];
/** What a panel takes: another session to reorder next to it, a workout or an exercise to join it as a block. */
const PANEL_ACCEPTS = [...CHIP_ACCEPTS, LIBRARY_DRAG];

// The block cards are white with a soft shadow and no outline, and their icon buttons borderless, as on the Day board.
const CARD_STYLE =
  '[&_[data-testid=session-block]]:border-transparent [&_[data-testid=session-block]]:shadow-panel [&_[data-testid=session-block]_[data-slot=button]]:border-transparent';

const ACTION_CLASS =
  'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-body font-medium whitespace-nowrap text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';

interface Props {
  session: TrainingSession;
  weekNumber: number;
  dayOfWeek: number;
  state: TemplateEditorState;
  readOnly: boolean;
  registry: SessionActionsRegistry;
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

/** One session of the day in its own tinted panel: header row with the session's actions, its block cards and its note. */
export default function TemplateDayPanel({ session, weekNumber, dayOfWeek, state, readOnly, registry, onBrowse }: Props) {
  const { t } = useTranslation();
  const sessionId = session.sessionId ?? '';
  const [copyOpen, setCopyOpen] = useState(false);
  const actions = useTemplateSessionActions(state, session);
  const draft = useMemo(() => draftFromSession(session, new Map()), [session]);
  const bodyParts = useSessionBodyParts(draft, NO_COPIES);
  const dayName = t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);

  const { ref: dropRef, isDropTarget } = useDroppable({ id: chipDropId(sessionId), accept: PANEL_ACCEPTS, disabled: readOnly });
  const {
    ref: dragRef,
    handleRef,
    isDragging,
  } = useDraggable({ id: `day-panel:${sessionId}`, type: CHIP_DRAG, data: { kind: 'chip', sessionId }, disabled: readOnly, sensors: LIBRARY_SENSORS });

  const pendingBlock = state.pendingEdit?.sessionId === sessionId ? state.pendingEdit.blockIndex : undefined;

  return (
    <section
      ref={(element) => {
        dropRef(element);
        // Read-only panels never register as draggable: dnd-kit would mark the whole panel as a disabled button.
        if (!readOnly) {
          dragRef(element);
        }
      }}
      data-testid="day-session-panel"
      aria-label={session.name ?? ''}
      onPointerDownCapture={() => state.activateSession(sessionId)}
      onFocusCapture={() => state.activateSession(sessionId)}
      data-drop-hint={isDropTarget ? '' : undefined}
      className={cn(
        'flex flex-col gap-3 rounded-2xl bg-grid p-3',
        CARD_STYLE,
        // Only the outline fades here: the panel keeps its own background while a drop is over it.
        'outline-2 -outline-offset-2 outline-dashed outline-transparent transition-[outline-color] duration-150 ease-out motion-reduce:transition-none',
        isDragging && 'opacity-50',
        isDropTarget && 'outline-training',
      )}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-3 gap-y-1.5">
          {!readOnly && (
            <button
              ref={handleRef}
              type="button"
              aria-label={t('trainingTemplates.editor.dayView.dragSession', { name: session.name ?? '' })}
              className="flex size-5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </button>
          )}
          <h2 className="min-w-0 truncate font-display text-panel-title font-semibold text-ink" title={session.name ?? ''}>
            {session.name}
          </h2>
          <span data-testid="panel-minutes" className="text-copy whitespace-nowrap text-muted-foreground">
            {t('trainingTemplates.editor.program.minutes', { count: sessionMinutes(session) })}
          </span>
          {bodyParts.main.length + bodyParts.also.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label={t('sessionsPage.editor.summary.bodyParts')}>
              {bodyParts.main.map((muscle) => (
                <li key={`main-${muscle}`}>
                  <MuscleChip muscle={muscle} main />
                </li>
              ))}
              {bodyParts.also.map((muscle) => (
                <li key={`also-${muscle}`}>
                  <MuscleChip muscle={muscle} main={false} />
                </li>
              ))}
            </ul>
          )}
        </div>
        {!readOnly && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button type="button" className={ACTION_CLASS} onClick={() => setCopyOpen(true)}>
              <Repeat2 className="size-4" aria-hidden="true" />
              {t('trainingTemplates.editor.sessionView.copy.button')}
            </button>
            <button type="button" className={ACTION_CLASS} disabled={actions.saving} onClick={actions.saveToMine}>
              <Timer className="size-4" aria-hidden="true" />
              {t('trainingTemplates.editor.sessionView.saveToMine.button')}
            </button>
            <button
              type="button"
              aria-label={t('trainingTemplates.editor.dayView.removeSession', { name: session.name ?? '' })}
              title={t('trainingTemplates.editor.dayView.removeSession', { name: session.name ?? '' })}
              onClick={actions.remove}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-card hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <OpenSessionBody
        session={session}
        edit={state.edit}
        readOnly={readOnly}
        registry={registry}
        onBrowse={onBrowse}
        autoEditIndex={pendingBlock}
        onAutoEditDone={state.clearPendingEdit}
      />

      <TemplateCopyWeeksDialog
        open={copyOpen}
        currentWeek={weekNumber}
        weekNumbers={state.doc.weeks.map((week) => week.weekNumber ?? 0)}
        dayName={dayName}
        sessionName={session.name ?? ''}
        onCancel={() => setCopyOpen(false)}
        onConfirm={(weeks) => {
          setCopyOpen(false);
          actions.copyToWeeks(weeks);
        }}
      />
    </section>
  );
}
