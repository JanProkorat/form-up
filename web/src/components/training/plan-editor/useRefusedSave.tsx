/**
 * The changes a lock refuses, marked where they are: an outline, a "!" with the reason and a way back. They are read
 * from the document against the loaded plan; a refused save's own list only fills the gap until that is refetched.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { GetTrainingPlanResponse } from '@/api/generated';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import RefusedExplanation, { type RefusedItem as Item } from '@/components/training/plan-editor/RefusedExplanation';
import {
  findLockConflicts,
  type LockReason,
  type TrainingLockModel,
} from '@/components/training/plan-editor/trainingLocks';
import { locateSession } from '@/components/training/templates/editor/templateEditorModel';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** One entry of the refusal's `sessions` list. */
interface Violation {
  sessionId: string | null;
  name: string | null;
  weekNumber: number;
  dayOfWeek: number;
  reason: LockReason;
}

function isViolation(value: unknown): value is Violation {
  return typeof value === 'object' && value !== null && 'weekNumber' in value && 'dayOfWeek' in value && 'reason' in value;
}

export function useRefusedSave(plan: GetTrainingPlanResponse, model: TrainingLockModel, clientFirstName: string, enabled: boolean) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState<{ violations: Violation[]; plan: GetTrainingPlanResponse }>();
  /** The mark whose popup is open; `first` opens the first one after a refused save. */
  const [open, setOpen] = useState<string>();

  function refuse(sessions: unknown) {
    setRefused({ violations: Array.isArray(sessions) ? sessions.filter(isViolation) : [], plan });
    setOpen('first');
  }

  function clear() {
    setRefused(undefined);
    setOpen(undefined);
  }

  function itemsOf(doc: ClientPlanDoc): Item[] {
    if (!enabled) {
      return [];
    }
    const item = (sessionId: string | undefined, key: string, weekNumber: number, dayOfWeek: number) => {
      const stored = sessionId ? locateSession(model.stored, sessionId) : undefined;
      const current = sessionId ? locateSession(doc, sessionId) : undefined;
      const moved = !current || (stored && (stored.weekNumber !== current.weekNumber || stored.dayOfWeek !== current.dayOfWeek));
      const home = stored ?? { weekNumber, dayOfWeek };
      return {
        key,
        tile: current && sessionId,
        day: moved ? { weekNumber: home.weekNumber, dayOfWeek: home.dayOfWeek } : undefined,
        name: stored?.session.name ?? current?.session.name ?? '',
        isNew: Boolean(sessionId) && !stored,
      };
    };
    const wasRefused = (sessionId: string | undefined, weekNumber: number, dayOfWeek: number) =>
      refused?.violations.some((violation) =>
        violation.sessionId
          ? violation.sessionId === sessionId
          : violation.weekNumber === weekNumber && violation.dayOfWeek === dayOfWeek,
      ) ?? false;
    const items: Item[] = findLockConflicts(model, doc).map((conflict) => ({
      ...item(conflict.sessionId, conflict.key, conflict.weekNumber, conflict.dayOfWeek),
      reason: (conflict.sessionId && model.session(conflict.sessionId).reason) || 'DayPassed',
      conflict,
      refusedOnSave: wasRefused(conflict.sessionId, conflict.weekNumber, conflict.dayOfWeek),
    }));
    if (refused?.plan === plan) {
      for (const violation of refused.violations) {
        const sessionId = violation.sessionId ?? undefined;
        const key = sessionId ? `session|${sessionId}` : `note|${violation.weekNumber}|${violation.dayOfWeek}`;
        if (!items.some((existing) => existing.key === key)) {
          items.push({ ...item(sessionId, key, violation.weekNumber, violation.dayOfWeek), reason: violation.reason, conflict: undefined, refusedOnSave: true });
        }
      }
    }
    return items;
  }

  const explain = (item: Item, doc: ClientPlanDoc, replace: (next: ClientPlanDoc) => void) => (
    <RefusedExplanation
      item={item}
      doc={doc}
      model={model}
      clientFirstName={clientFirstName}
      onRestore={(restored) => {
        setOpen(undefined);
        replace(restored);
      }}
    />
  );

  /** The "!" with its popup, for one item. */
  function mark(item: Item, label: string, isFirst: boolean, doc: ClientPlanDoc, replace: (next: ClientPlanDoc) => void) {
    const shown = open === item.key || (open === 'first' && isFirst);
    const titleId = `refused-${item.key}`;
    return (
      <Popover open={shown} onOpenChange={(next) => setOpen(next ? item.key : undefined)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t('clientTrainingEditor.refused.why', { name: label })}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-destructive text-meta font-bold text-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            !
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="end"
          aria-labelledby={titleId}
          className="flex w-72 flex-col gap-2 rounded-xl border-destructive bg-card p-3"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex items-start gap-2">
            <h2 id={titleId} className="min-w-0 flex-1 text-copy font-bold text-ink">
              {t(item.tile ? 'clientTrainingEditor.refused.sessionTitle' : 'clientTrainingEditor.refused.dayTitle')}
            </h2>
            <button
              type="button"
              aria-label={t('trainingTemplates.editor.popover.close')}
              onClick={() => setOpen(undefined)}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          {explain(item, doc, replace)}
        </PopoverContent>
      </Popover>
    );
  }

  /** What the editor marks for the document being edited. */
  function marks(doc: ClientPlanDoc, replace: (next: ClientPlanDoc) => void) {
    const items = itemsOf(doc);
    const onDay = (weekNumber: number, dayOfWeek: number) =>
      items.filter((item) => item.day?.weekNumber === weekNumber && item.day.dayOfWeek === dayOfWeek);
    const dayName = (dayOfWeek: number) => t(`trainingTemplates.editor.sessionView.dayLong.${dayOfWeek}`);
    return {
      session: (sessionId: string) => {
        const item = items.find((candidate) => candidate.tile === sessionId);
        return item && mark(item, item.name, item === items[0], doc, replace);
      },
      day: (weekNumber: number, dayOfWeek: number) => {
        const found = onDay(weekNumber, dayOfWeek);
        if (found.length === 0) {
          return undefined;
        }
        // A tile carries its own mark; only what has no tile is explained on the day.
        const item = found.find((candidate) => !candidate.tile);
        return { mark: item && mark(item, dayName(dayOfWeek), item === items[0], doc, replace) };
      },
      /** The Day view's banners: everything refused on the shown day. */
      alerts: (weekNumber: number, dayOfWeek: number) =>
        items
          .filter((item) => {
            const place = item.day ?? (item.tile ? locateSession(doc, item.tile) : undefined);
            return place?.weekNumber === weekNumber && place.dayOfWeek === dayOfWeek;
          })
          .map((item) => (
            <div key={item.key} role="alert" className="flex flex-col gap-2 rounded-xl border border-destructive bg-card px-3.5 py-2.5">
              <p className="text-copy font-bold text-ink">
                {item.name && `${item.name}: `}
                {t(item.tile ? 'clientTrainingEditor.refused.sessionTitle' : 'clientTrainingEditor.refused.dayTitle')}
              </p>
              {explain(item, doc, replace)}
            </div>
          )),
    };
  }

  return { refuse, clear, marks };
}
