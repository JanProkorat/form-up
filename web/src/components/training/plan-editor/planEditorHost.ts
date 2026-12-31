import { createContext, useContext, type ReactNode } from 'react';
import type { PlanFields } from '@/components/training/sessions/editor/sessionEditorModel';
import type { CapReason } from '@/components/training/templates/editor/templateEditorModel';

/** The i18n keys of the editor's copy that names what is being edited. */
export interface PlanEditorTexts {
  backLabel: string;
  breadcrumb: string;
  untitled: string;
  readOnly: string;
  conflict: string;
  saveFailed: string;
  addFailed: string;
  nameRequired: string;
  /** Gets `max`. */
  weeksRange: string;
  weeksCap: string;
  emptyWeekHint: string;
  noOtherWeeks: string;
  leaveBody: string;
}

export const TEMPLATE_EDITOR_TEXTS: PlanEditorTexts = {
  backLabel: 'trainingTemplates.editor.back',
  breadcrumb: 'trainingTemplates.title',
  untitled: 'trainingTemplates.editor.header.untitled',
  readOnly: 'trainingTemplates.editor.readOnly',
  conflict: 'trainingTemplates.editor.conflict.message',
  saveFailed: 'trainingTemplates.editor.errors.saveFailed',
  addFailed: 'trainingTemplates.editor.errors.addFailed',
  nameRequired: 'trainingTemplates.editor.errors.nameRequired',
  weeksRange: 'trainingTemplates.editor.errors.weeks',
  weeksCap: 'trainingTemplates.editor.refused.weeks',
  emptyWeekHint: 'trainingTemplates.editor.weekOps.emptyHint',
  noOtherWeeks: 'trainingTemplates.editor.sessionView.copy.noWeeks',
  leaveBody: 'workoutsPage.editor.leave.body',
};

export const CLIENT_EDITOR_TEXTS: PlanEditorTexts = {
  backLabel: 'clientTrainingEditor.back',
  breadcrumb: 'clientPlanEditor.clientFallback',
  untitled: 'clientTrainingEditor.untitled',
  readOnly: 'clientPlanEditor.readOnly',
  conflict: 'clientPlanEditor.conflict.message',
  saveFailed: 'clientTrainingEditor.errors.saveFailed',
  addFailed: 'clientTrainingEditor.errors.addFailed',
  nameRequired: 'clientTrainingEditor.errors.nameRequired',
  weeksRange: 'clientTrainingEditor.errors.weeks',
  weeksCap: 'clientTrainingEditor.errors.weeksCap',
  emptyWeekHint: 'clientTrainingEditor.emptyWeekHint',
  noOtherWeeks: 'clientTrainingEditor.noOtherWeeks',
  leaveBody: 'clientTrainingEditor.leaveBody',
};

/** What is locked against changes; nothing by default. */
export interface PlanLocks {
  session?: (sessionId: string) => boolean;
  day?: (weekNumber: number, dayOfWeek: number) => boolean;
}

export type DayMark = 'done' | 'partly' | 'missed';

export interface DayResults {
  /** Minutes the client logged, when any were. */
  minutes: number | undefined;
  /** "7 of 8 exercises done". */
  exercises: string;
}

/** What a host shows on top of the plan: lock icons, statuses and its own view of a locked session. */
export interface PlanDecorations {
  session: (sessionId: string) => { locked: boolean; status?: DayMark; label?: string; conflict?: ReactNode };
  /** Set for a day holding a change a lock refuses; `mark` explains it when no tile can. */
  dayConflict?: (weekNumber: number, dayOfWeek: number) => { mark?: ReactNode } | undefined;
  week: (weekNumber: number) => { published: boolean; label: string; currentLabel?: string };
  /** The "Today" text on today's day, else undefined. */
  today: (weekNumber: number, dayOfWeek: number) => string | undefined;
  /** The weakest status among a day's sessions. */
  day: (weekNumber: number, dayOfWeek: number) => { status: DayMark; label: string } | undefined;
  /** Replaces the popover body of a locked session. */
  popup: (sessionId: string, close: () => void, openDay: () => void) => ReactNode | undefined;
  /** Replaces the Day view panel of a locked session. */
  panel: (sessionId: string) => ReactNode | undefined;
  /** What was done on a day with recorded results, for its total card. */
  dayResults: (weekNumber: number, dayOfWeek: number) => DayResults | undefined;
  /** Why the shown day is read-only. */
  dayBanner: (weekNumber: number, dayOfWeek: number) => ReactNode;
}

/** What a host of the shared editor supplies to the components inside it. */
export interface PlanEditorHost {
  texts: PlanEditorTexts;
  planFields: PlanFields;
  /** Sessions the last refused save named a field of. */
  refusedSessions?: ReadonlySet<string>;
  locks: PlanLocks;
  /** Extra line of a week, shown in its grid row and in the Day view's header. */
  renderWeekMeta?: (weekNumber: number) => ReactNode;
  decor?: PlanDecorations;
  /** The control at the end of a week's header line. */
  renderWeekAction?: (weekNumber: number) => ReactNode;
}

export const TEMPLATE_EDITOR_HOST: PlanEditorHost = { texts: TEMPLATE_EDITOR_TEXTS, planFields: 'keep', locks: {} };

/** Defaults to the template editor, so its components also work on their own. */
export const PlanEditorHostContext = createContext<PlanEditorHost>(TEMPLATE_EDITOR_HOST);

export function usePlanEditorHost(): PlanEditorHost {
  return useContext(PlanEditorHostContext);
}

/** A session is locked on its own or with its day. */
export function isSessionLocked(locks: PlanLocks, sessionId: string | undefined, weekNumber: number, dayOfWeek: number): boolean {
  return Boolean(locks.day?.(weekNumber, dayOfWeek) || (sessionId && locks.session?.(sessionId)));
}

/** The toast key of a change a validator cap refused. */
export function refusedKey(reason: CapReason, texts: PlanEditorTexts): string {
  return reason === 'weeks' ? texts.weeksCap : `trainingTemplates.editor.refused.${reason}`;
}
