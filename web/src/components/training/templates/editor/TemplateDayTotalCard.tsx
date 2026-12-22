import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StickyNote, X } from 'lucide-react';
import type { MuscleGroup } from '@/api/generated';
import type { DayResults } from '@/components/training/plan-editor/planEditorHost';
import TemplateBodyPartsText from '@/components/training/templates/editor/TemplateBodyPartsText';
import TemplateTimeFigure from '@/components/training/templates/editor/TemplateTimeFigure';
import { MAX_NOTE_LENGTH } from '@/components/training/templates/editor/templateEditorModel';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Props {
  minutes: number;
  sessions: number;
  blocks: number;
  exercises: number;
  mainMuscles: readonly MuscleGroup[];
  alsoMuscles: readonly MuscleGroup[];
  note: string | undefined;
  readOnly: boolean;
  onNoteChange: (note: string) => void;
  /** What was done, shown instead of the planned time and exercise count. */
  done?: DayResults;
}

/**
 * The day's summary: total time as the main figure, the counts, and the body parts it mainly and also works. Below, the
 * day's note, added and edited as in the nutrition editor's day card.
 */
export default function TemplateDayTotalCard({ minutes, sessions, blocks, exercises, mainMuscles, alsoMuscles, note, readOnly, onNoteChange, done }: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const hasNote = Boolean(note);
  // A day with a note keeps its line open; an empty line goes away once it loses focus.
  const showNote = readOnly ? hasNote : hasNote || editing;
  const counts = [
    t('trainingTemplates.editor.dayView.sessionCount', { count: sessions }),
    t('trainingTemplates.editor.popover.blockCount', { count: blocks }),
    done?.exercises ?? t('trainingTemplates.editor.popover.exerciseCount', { count: exercises }),
  ].join(' · ');

  return (
    <section
      data-testid="day-total"
      aria-label={t('trainingTemplates.editor.dayView.dayTotal')}
      className="flex flex-col rounded-xl border border-line bg-card text-body"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5">
        {done?.minutes === undefined ? (
          <TemplateTimeFigure total={minutes} />
        ) : (
          <span className="font-display text-panel-title font-semibold text-ink">
            {t('clientTrainingEditor.results.minutesDone', { done: done.minutes, planned: minutes })}
          </span>
        )}
        <span className="text-muted-foreground">{counts}</span>
        <TemplateBodyPartsText
          main={mainMuscles}
          also={alsoMuscles}
          testId="day-body-parts"
          className="flex-1 border-l border-line pl-4"
        />
        {!readOnly && (
          <button
            type="button"
            data-testid="day-note-toggle"
            disabled={hasNote}
            title={hasNote ? t('trainingTemplates.editor.notes.shownBelow') : undefined}
            onClick={() => setEditing(true)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-body font-semibold text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
              !hasNote && 'cursor-pointer hover:bg-muted hover:text-ink',
            )}
          >
            <StickyNote className="size-4 shrink-0" aria-hidden="true" />
            {t('trainingTemplates.editor.notes.dayAddButton')}
          </button>
        )}
      </div>
      {showNote && (
        <div className="flex items-center gap-2 border-t border-line px-4 py-1">
          <StickyNote className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {readOnly ? (
            <p className="min-w-0 flex-1 py-1.5 text-ink [overflow-wrap:anywhere]">{note}</p>
          ) : (
            <>
              <Input
                value={note ?? ''}
                maxLength={MAX_NOTE_LENGTH}
                autoFocus={editing}
                aria-label={t('trainingTemplates.editor.notes.dayField')}
                placeholder={t('trainingTemplates.editor.notes.dayPlaceholder')}
                onChange={(event) => onNoteChange(event.target.value)}
                onFocus={() => setEditing(true)}
                onBlur={() => setEditing(false)}
                className="h-8 flex-1 border-transparent bg-transparent px-1 shadow-none"
              />
              <button
                type="button"
                data-testid="day-note-remove"
                aria-label={t('trainingTemplates.editor.notes.removeDay')}
                title={t('trainingTemplates.editor.notes.removeDay')}
                onClick={() => {
                  setEditing(false);
                  onNoteChange('');
                }}
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
