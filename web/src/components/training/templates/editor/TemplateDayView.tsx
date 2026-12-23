import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/react';
import { Moon, Plus } from 'lucide-react';
import { useSessionBodyParts } from '@/components/training/sessions/editor/useSessionBodyParts';
import TemplateDayHeader from '@/components/training/templates/editor/TemplateDayHeader';
import TemplateDayPanel from '@/components/training/templates/editor/TemplateDayPanel';
import TemplateDayTotalCard from '@/components/training/templates/editor/TemplateDayTotalCard';
import { CustomSessionBody } from '@/components/training/templates/editor/TemplateSessionBody';
import { DAY_ACCEPTS, dayDropId } from '@/components/training/templates/editor/template-editor-drag';
import type { SessionActionsRegistry } from '@/components/training/templates/editor/template-session-drag';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { dayOf, isRestDay, sessionMinutes, setDayNote, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';
import { draftFromSession } from '@/components/training/templates/editor/templateSessionAdapter';
import type { PlanEditorState } from '@/components/training/templates/editor/usePlanEditorState';
import { cn } from '@/lib/utils';

const NO_COPIES: never[] = [];
const EMPTY_SESSION = { workouts: [], standaloneExercises: [] };

interface Props<D extends WeeksDoc> {
  state: PlanEditorState<D>;
  /** Another coach's template: browsing only. */
  readOnly: boolean;
  /** Where each session on the day registers its library actions, for the editor shell. */
  registry: SessionActionsRegistry;
  /** The empty state's "browse" buttons open the Library tab on this sub-tab. */
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

interface AddProps {
  weekNumber: number;
  dayOfWeek: number;
  dayName: string;
  onAdd: () => void;
}

/** The dashed "+ Add session to <day>" button; a workout or exercise dropped on it starts a new session. */
function AddSessionButton({ weekNumber, dayOfWeek, dayName, onAdd }: AddProps) {
  const { t } = useTranslation();
  const { ref, isDropTarget } = useDroppable({ id: dayDropId(weekNumber, dayOfWeek), accept: DAY_ACCEPTS });
  return (
    <button
      ref={ref}
      type="button"
      data-testid="day-add-session"
      onClick={onAdd}
      className={cn(
        'flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed text-copy font-bold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
        isDropTarget ? 'border-training bg-training-soft' : 'border-line',
      )}
    >
      <Plus className="size-4" aria-hidden="true" />
      {t('trainingTemplates.editor.dayView.addSessionTo', { day: dayName })}
    </button>
  );
}

/** The Day view: week navigation and weekday pills, the day's total and every session of the day stacked in its own panel. */
export default function TemplateDayView<D extends WeeksDoc>({ state, readOnly, registry, onBrowse }: Props<D>) {
  const { t } = useTranslation();
  const { locks, decor } = usePlanEditorHost();
  const { doc, draft } = state;
  const { weekNumber, dayOfWeek } = state.dayPosition;
  const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  const sessions = useMemo(() => (week && dayOf(week, dayOfWeek)?.sessions) || [], [week, dayOfWeek]);
  const dayName = t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);

  const dayDraft = useMemo(() => {
    const blocks = sessions.flatMap((session) => draftFromSession(session, new Map()).blocks);
    return { ...draftFromSession(EMPTY_SESSION, new Map()), blocks };
  }, [sessions]);
  const bodyParts = useSessionBodyParts(dayDraft, NO_COPIES);
  const dayReadOnly = readOnly || Boolean(locks.day?.(weekNumber, dayOfWeek));
  const minutes = sessions.reduce((total, session) => total + sessionMinutes(session), 0);
  const exercises = dayDraft.blocks.reduce((total, block) => total + block.exercises.length, 0);

  function addSession() {
    state.startCustomSession(weekNumber, dayOfWeek);
  }

  return (
    <div data-testid="template-day-view" className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-3.5">
      <TemplateDayHeader
        weeks={doc.weeks}
        weekNumber={weekNumber}
        dayOfWeek={dayOfWeek}
        readOnly={readOnly}
        onGo={state.goToDay}
        onAddWeek={() => void state.addWeek()}
      />
      {decor?.dayBanner(weekNumber, dayOfWeek)}
      <TemplateDayTotalCard
        minutes={minutes}
        done={decor?.dayResults(weekNumber, dayOfWeek)}
        sessions={sessions.length}
        blocks={dayDraft.blocks.length}
        exercises={exercises}
        mainMuscles={bodyParts.main}
        alsoMuscles={bodyParts.also}
        note={(week && dayOf(week, dayOfWeek)?.note) || undefined}
        readOnly={dayReadOnly}
        onNoteChange={(note) => state.edit((current) => setDayNote(current, weekNumber, dayOfWeek, note), `day-note:${weekNumber}:${dayOfWeek}`)}
      />
      <div data-testid="day-scroll" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {sessions.map((session) => {
          const locked = decor?.panel(session.sessionId ?? '');
          return locked ? (
            <Fragment key={session.sessionId}>{locked}</Fragment>
          ) : (
            <TemplateDayPanel
              key={session.sessionId}
              session={session}
              weekNumber={weekNumber}
              dayOfWeek={dayOfWeek}
              state={state}
              readOnly={readOnly}
              registry={registry}
              onBrowse={onBrowse}
            />
          );
        })}
        {draft && (
          <section data-testid="day-new-session" aria-label={t('trainingTemplates.editor.sessionView.newSession')} className="flex flex-col gap-3 rounded-2xl bg-grid p-3">
            <CustomSessionBody key={draft.sessionId} target={draft} state={state} registry={registry} onBrowse={onBrowse} />
          </section>
        )}
        {sessions.length === 0 && !draft && (
          <p data-testid="day-empty" className="flex items-center gap-2 px-1 text-body text-muted-foreground">
            {isRestDay(doc, dayOfWeek) && <Moon className="size-4" aria-hidden="true" />}
            {isRestDay(doc, dayOfWeek) ? t('trainingTemplates.editor.sessionView.restDay') : t('trainingTemplates.editor.dayView.empty')}
          </p>
        )}
        {!dayReadOnly && !draft && <AddSessionButton weekNumber={weekNumber} dayOfWeek={dayOfWeek} dayName={dayName} onAdd={addSession} />}
      </div>
    </div>
  );
}
