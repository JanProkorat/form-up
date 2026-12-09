import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Plus, Repeat2, Timer } from 'lucide-react';
import type { SessionExerciseCopyDto, TrainingTemplateWeek } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { useSessionBodyParts } from '@/components/training/sessions/editor/useSessionBodyParts';
import TemplateCopyWeeksDialog from '@/components/training/templates/editor/TemplateCopyWeeksDialog';
import { CustomSessionBody, OpenSessionBody } from '@/components/training/templates/editor/TemplateSessionBody';
import type { SessionViewActions } from '@/components/training/templates/editor/template-session-drag';
import {
  dayOf,
  isRestDay,
  locateSession,
  sessionMinutes,
} from '@/components/training/templates/editor/templateEditorModel';
import {
  buildCreateSessionRequest,
  copySessionToWeeks,
  draftFromSession,
  linkSessionSource,
} from '@/components/training/templates/editor/templateSessionAdapter';
import type { TemplateEditorState } from '@/components/training/templates/editor/useTemplateEditorState';
import { Button } from '@/components/ui/button';
import { useCreateSession } from '@/hooks/useSessionsQueries';
import { showApiError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast';

const NO_COPIES: readonly SessionExerciseCopyDto[] = [];
const DAYS = [1, 2, 3, 4, 5, 6, 7];

interface Props {
  state: TemplateEditorState;
  /** Another coach's template: browsing only. */
  readOnly: boolean;
  /** Filled by the open session so the editor shell can route library "+" and drops to it. */
  actionsRef: RefObject<SessionViewActions | null>;
  /** The empty state's "browse" buttons open the Library tab on this sub-tab. */
  onBrowse: (tab: 'workouts' | 'exercises') => void;
}

interface DayCardProps {
  weekNumber: number;
  dayOfWeek: number;
  week: TrainingTemplateWeek | undefined;
  rest: boolean;
  selected: boolean;
  disabled: boolean;
  onGo: (weekNumber: number, dayOfWeek: number) => void;
}

function DayCard({ weekNumber, dayOfWeek, week, rest, selected, disabled, onGo }: DayCardProps) {
  const { t } = useTranslation();
  const sessions = (week && dayOf(week, dayOfWeek)?.sessions) || [];
  const minutes = sessions.reduce((total, session) => total + sessionMinutes(session), 0);
  const dayName = t(`trainingTemplates.editor.days.${dayOfWeek}`);
  return (
    <button
      type="button"
      data-testid={`session-day-${dayOfWeek}`}
      aria-pressed={selected}
      aria-label={t('trainingTemplates.editor.sessionView.goToDay', { week: weekNumber, day: dayName })}
      disabled={disabled}
      onClick={() => onGo(weekNumber, dayOfWeek)}
      className={cn(
        'flex min-h-20 min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border bg-card px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default',
        selected ? 'border-2 border-ink' : 'border-line hover:bg-muted',
      )}
    >
      <span className="flex items-baseline justify-between gap-1">
        <span className="text-copy font-bold text-ink">{dayName}</span>
        {minutes > 0 && <span className="text-meta whitespace-nowrap text-muted-foreground">{t('trainingTemplates.editor.program.load', { count: minutes })}</span>}
      </span>
      {sessions.length > 0 ? (
        sessions.map((session) => (
          <span key={session.sessionId} className="truncate text-body text-ink">
            {session.name}
          </span>
        ))
      ) : (
        <span className="truncate text-body text-muted-foreground">{rest ? t('trainingTemplates.editor.sessionView.restDay') : '—'}</span>
      )}
    </button>
  );
}

/** The Session view: week strip, day cards, the day's session chips and the open session's blocks (boards 57-05, 57-07). */
export default function TemplateSessionView({ state, readOnly, actionsRef, onBrowse }: Props) {
  const { t } = useTranslation();
  const { doc, draft, selectedSessionId } = state;
  const stripRef = useRef<HTMLDivElement>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const createSession = useCreateSession();

  const located = selectedSessionId ? locateSession(doc, selectedSessionId) : undefined;
  const position = draft ?? located;
  const firstSession = doc.weeks.flatMap((week) => (week.days ?? []).flatMap((day) => day.sessions ?? []))[0];

  // The open session is gone (undo of a copy or of the first block): back to the Program view.
  const vanished = !draft && selectedSessionId !== null && !located;
  const { setView, openSession } = state;
  useEffect(() => {
    if (vanished) {
      setView('program');
    }
  }, [vanished, setView]);
  // Opened through the toggle with nothing selected: show the first session.
  const unselectedId = !draft && selectedSessionId === null ? firstSession?.sessionId : undefined;
  useEffect(() => {
    if (unselectedId) {
      openSession(unselectedId);
    }
  }, [unselectedId, openSession]);

  const bodyDraft = useMemo(() => draftFromSession(located?.session ?? { workouts: [], standaloneExercises: [] }, new Map()), [located]);
  const bodyParts = useSessionBodyParts(bodyDraft, NO_COPIES);

  if (!position) {
    return (
      <div data-testid="template-session-view" className="flex flex-col items-start gap-3 p-2">
        <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.sessionView.none')}</p>
        <Button type="button" variant="outline" onClick={() => state.setView('program')}>
          <ChevronLeft aria-hidden="true" />
          {t('trainingTemplates.editor.view.program')}
        </Button>
      </div>
    );
  }

  const { weekNumber, dayOfWeek } = position;
  const week = doc.weeks.find((candidate) => candidate.weekNumber === weekNumber);
  const daySessions = (week && dayOf(week, dayOfWeek)?.sessions) || [];
  const dayName = t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);
  const sessionName = located?.session.name ?? '';

  function go(toWeek: number, toDay: number) {
    if (toWeek === weekNumber && toDay === dayOfWeek) {
      return;
    }
    const target = doc.weeks.find((candidate) => candidate.weekNumber === toWeek);
    const first = (target && dayOf(target, toDay)?.sessions?.[0]?.sessionId) || undefined;
    if (first) {
      state.openSession(first);
    } else if (!readOnly) {
      state.startCustomSession(toWeek, toDay);
    }
  }

  function scrollStrip(direction: 1 | -1) {
    stripRef.current?.scrollBy?.({ left: direction * 240, behavior: 'smooth' });
  }

  function copyToWeeks(weekNumbers: number[]) {
    setCopyOpen(false);
    if (!located) {
      return;
    }
    const sessionId = located.session.sessionId ?? '';
    const result = copySessionToWeeks(state.doc, sessionId, weekNumbers);
    if (result.copied.length > 0) {
      state.edit(() => result.doc);
      useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.copy.done', { count: result.copied.length }), 'success');
    }
    for (const refused of result.refused) {
      useToastStore
        .getState()
        .addToast(`${t('trainingTemplates.editor.program.week', { number: refused.weekNumber })}: ${t(`trainingTemplates.editor.refused.${refused.reason}`)}`, 'error');
    }
  }

  function saveToMine() {
    if (!located) {
      return;
    }
    const sessionId = located.session.sessionId ?? '';
    createSession.mutate(buildCreateSessionRequest(located.session), {
      onSuccess: (created) => {
        if (created.templateId) {
          const templateId = created.templateId;
          state.edit((current) => linkSessionSource(current, sessionId, templateId));
        }
        useToastStore.getState().addToast(t('trainingTemplates.editor.sessionView.saveToMine.done', { name: sessionName }), 'success');
      },
      onError: (error) => showApiError(error, 'trainingTemplates.editor.sessionView.saveToMine.failed'),
    });
  }

  const canAct = !readOnly && !draft && located !== undefined;

  return (
    <div data-testid="template-session-view" className="@container flex min-w-0 flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <Button type="button" variant="outline" className="shrink-0" onClick={() => state.setView('program')}>
            <ChevronLeft aria-hidden="true" />
            {t('trainingTemplates.editor.view.program')}
          </Button>
          <p data-testid="session-crumb" className="min-w-0 truncate text-copy text-muted-foreground">
            {[
              t('trainingTemplates.editor.program.week', { number: weekNumber }),
              dayName,
              draft ? t('trainingTemplates.editor.sessionView.newSessionCrumb') : sessionName,
            ].join(' · ')}
          </p>
        </div>
        {!readOnly && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={!canAct} onClick={() => setCopyOpen(true)}>
              <Repeat2 aria-hidden="true" />
              {t('trainingTemplates.editor.sessionView.copy.button')}
            </Button>
            <Button type="button" variant="outline" disabled={!canAct || createSession.isPending} onClick={saveToMine}>
              <Timer aria-hidden="true" />
              {t('trainingTemplates.editor.sessionView.saveToMine.button')}
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-full" aria-label={t('trainingTemplates.editor.sessionView.earlier')} onClick={() => scrollStrip(-1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <div ref={stripRef} className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5">
          {doc.weeks.map((candidate) => {
            const number = candidate.weekNumber ?? 0;
            const selected = number === weekNumber;
            return (
              <button
                key={number}
                type="button"
                aria-pressed={selected}
                onClick={() => go(number, dayOfWeek)}
                className={cn(
                  'h-8 shrink-0 cursor-pointer rounded-full border px-3 text-copy font-bold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  selected ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
                )}
              >
                {t('trainingTemplates.editor.program.week', { number })}
              </button>
            );
          })}
        </div>
        <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-full" aria-label={t('trainingTemplates.editor.sessionView.later')} onClick={() => scrollStrip(1)}>
          <ChevronRight aria-hidden="true" />
        </Button>
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0 rounded-full border-dashed"
            aria-label={t('trainingTemplates.editor.program.addWeek')}
            title={t('trainingTemplates.editor.program.addWeek')}
            onClick={() => void state.addWeek()}
          >
            <Plus aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-2.5">
        {DAYS.map((day) => {
          const empty = ((week && dayOf(week, day)?.sessions) || []).length === 0;
          return (
            <DayCard
              key={day}
              weekNumber={weekNumber}
              dayOfWeek={day}
              week={week}
              rest={isRestDay(doc, day)}
              selected={day === dayOfWeek}
              disabled={readOnly && empty}
              onGo={go}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* The chips never shrink: a long tag list wraps onto its own line instead (#2563). */}
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
          {daySessions.map((session) => {
            const selected = !draft && session.sessionId === selectedSessionId;
            return (
              <button
                key={session.sessionId}
                type="button"
                data-testid="session-view-chip"
                aria-pressed={selected}
                onClick={() => state.openSession(session.sessionId ?? '')}
                className={cn(
                  'h-9 max-w-full cursor-pointer truncate rounded-full border px-3.5 text-copy font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  selected ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
                )}
              >
                {`${session.name ?? ''} · ${t('trainingTemplates.editor.program.load', { count: sessionMinutes(session) })}`}
              </button>
            );
          })}
          {draft && (
            <span aria-current="true" className="inline-flex h-9 items-center rounded-full border border-ink bg-ink px-3.5 text-copy font-bold text-primary-foreground">
              {t('trainingTemplates.editor.sessionView.newSession')}
            </span>
          )}
          {!readOnly && !draft && (
            <Button type="button" variant="outline" className="h-9 rounded-full px-3.5" onClick={() => state.startCustomSession(weekNumber, dayOfWeek)}>
              <Plus aria-hidden="true" />
              {t('trainingTemplates.editor.sessionView.addSession')}
            </Button>
          )}
        </div>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-copy text-muted-foreground">
          <span>{t('trainingTemplates.editor.sessionView.dayWeek', { day: dayName, week: weekNumber })}</span>
          {[...bodyParts.main, ...bodyParts.also].length > 0 && (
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
      </div>

      {draft ? (
        <CustomSessionBody key={`custom:${draft.sessionId}`} target={draft} state={state} actionsRef={actionsRef} onBrowse={onBrowse} />
      ) : located ? (
        <OpenSessionBody
          key={located.session.sessionId}
          session={located.session}
          edit={state.edit}
          readOnly={readOnly}
          actionsRef={actionsRef}
          onBrowse={onBrowse}
        />
      ) : null}

      <TemplateCopyWeeksDialog
        open={copyOpen}
        currentWeek={weekNumber}
        weekNumbers={doc.weeks.map((candidate) => candidate.weekNumber ?? 0)}
        dayName={dayName}
        sessionName={sessionName}
        onCancel={() => setCopyOpen(false)}
        onConfirm={copyToWeeks}
      />
    </div>
  );
}
