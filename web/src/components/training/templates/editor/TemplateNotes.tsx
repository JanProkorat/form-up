import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StickyNote, X } from 'lucide-react';
import type { TrainingTemplateWeek } from '@/api/generated';
import { MAX_NOTE_LENGTH, weekNoteFlipKey, weekdayNoteSummary, weekdayNotesReplaced } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const ICON_BUTTON =
  'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50';

interface WeekNoteStripProps {
  weekNumber: number;
  note: string | undefined;
  readOnly: boolean;
  /** The week menu just asked for the note: the field takes focus. */
  focus: boolean;
  onChange: (note: string) => void;
  /** The field lost focus; an empty strip goes away then. */
  onBlur: () => void;
}

/** The week's note: a strip under the week's days, edited in place like the nutrition editor's day note. */
export function WeekNoteStrip({ weekNumber, note, readOnly, focus, onChange, onBlur }: WeekNoteStripProps) {
  const { t } = useTranslation();
  const label = t('trainingTemplates.editor.notes.weekLabel', { number: weekNumber });
  const inputRef = useRef<HTMLInputElement>(null);
  // The week menu is still closing when the strip appears; its focus trap would take focus straight back.
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focus) {
      return undefined;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [focus]);

  return (
    <div
      data-testid={`week-note-${weekNumber}`}
      data-flip-key={weekNoteFlipKey(weekNumber)}
      className="col-span-7 col-start-2 mt-2 flex min-w-0 items-center gap-2 rounded-lg bg-training-soft px-3 py-0.5 text-body text-training-ink"
    >
      <StickyNote className="size-4 shrink-0" aria-hidden="true" />
      {readOnly ? (
        <p className="min-w-0 flex-1 py-1.5 [overflow-wrap:anywhere]">{note}</p>
      ) : (
        <>
          <Input
            ref={inputRef}
            value={note ?? ''}
            maxLength={MAX_NOTE_LENGTH}
            aria-label={label}
            placeholder={t('trainingTemplates.editor.notes.weekPlaceholder')}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => {
              focusedOnce.current = true;
            }}
            onBlur={() => {
              // A blur before the field was ever focused is the closing menu, not the user leaving.
              if (focusedOnce.current) {
                onBlur();
              }
            }}
            className="h-8 flex-1 border-transparent bg-transparent px-1 text-training-ink shadow-none"
          />
          <button
            type="button"
            aria-label={t('trainingTemplates.editor.notes.removeWeek', { number: weekNumber })}
            title={t('trainingTemplates.editor.notes.remove')}
            onClick={() => {
              onChange('');
              onBlur();
            }}
            className={ICON_BUTTON}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

interface DayNoteProps {
  weekNumber: number;
  dayName: string;
  note: string | undefined;
  readOnly: boolean;
  onChange: (note: string) => void;
  /** The key the column and week slides find this note by (`data-flip-key`). */
  flipKey?: string;
}

/**
 * One day's note in the week grid: a line at the bottom of the cell once it has one, else a note button that shows
 * on hover in the cell's corner (so the row never changes height on hover). Both open the note in a popover.
 */
export function DayNote({ weekNumber, dayName, note, readOnly, onChange, flipKey }: DayNoteProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = t('trainingTemplates.editor.notes.dayLabel', { day: dayName, week: weekNumber });

  if (readOnly) {
    return note ? (
      <p data-flip-key={flipKey} className="relative mt-auto line-clamp-2 rounded-md bg-training-soft px-1.5 py-0.5 text-meta text-training-ink" title={note}>
        {note}
      </p>
    ) : null;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {note ? (
          <button
            type="button"
            aria-label={label}
            title={note}
            data-flip-key={flipKey}
            className="relative mt-auto flex min-w-0 cursor-pointer items-center gap-1 rounded-md bg-training-soft px-1.5 py-0.5 text-left text-meta text-training-ink outline-none hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <StickyNote className="size-3 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{note}</span>
          </button>
        ) : (
          <button
            type="button"
            aria-label={label}
            title={t('trainingTemplates.editor.notes.dayAdd')}
            className={cn(
              ICON_BUTTON,
              'absolute right-0.5 bottom-0.5 z-10 size-5 opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100',
              open && 'opacity-100',
            )}
          >
            <StickyNote className="size-3" aria-hidden="true" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-2 p-3">
        <span className="text-meta font-bold text-muted-foreground">{label}</span>
        <Textarea
          value={note ?? ''}
          maxLength={MAX_NOTE_LENGTH}
          autoFocus
          aria-label={label}
          placeholder={t('trainingTemplates.editor.notes.dayPlaceholder')}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-20 text-body"
        />
        <div className="flex justify-between gap-2">
          {note ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              {t('trainingTemplates.editor.notes.remove')}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            {t('trainingTemplates.editor.notes.done')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface WeekdayNoteButtonProps {
  dayOfWeek: number;
  dayName: string;
  weeks: readonly TrainingTemplateWeek[];
  /** Puts the note on this weekday in every week; an empty one removes it from all of them. */
  onApply: (note: string) => void;
}

/**
 * The note button beside a weekday's name. No note is kept on the weekday itself: Apply writes the text into that
 * day's note in every week, saying first how many different notes it would replace.
 */
export function WeekdayNoteButton({ dayOfWeek, dayName, weeks, onApply }: WeekdayNoteButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const { shared, withNote } = weekdayNoteSummary(weeks, dayOfWeek);
  const replaced = weekdayNotesReplaced(weeks, dayOfWeek, draft);
  const base = 'trainingTemplates.editor.notes.weekday';

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(shared ?? '');
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t(`${base}.button`, { day: dayName })}
          title={t(`${base}.button`, { day: dayName })}
          className={cn(ICON_BUTTON, 'size-5', shared && 'bg-training-soft text-training-ink hover:bg-training-soft hover:text-training-ink')}
        >
          <StickyNote className="size-3" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="flex w-80 flex-col gap-2 p-3 text-left font-normal">
        <span className="text-copy font-bold text-ink">{t(`${base}.title`, { day: dayName })}</span>
        <p className="text-meta text-muted-foreground">{t(`${base}.hint`)}</p>
        <Textarea
          value={draft}
          maxLength={MAX_NOTE_LENGTH}
          autoFocus
          aria-label={t(`${base}.field`, { day: dayName })}
          placeholder={t('trainingTemplates.editor.notes.dayPlaceholder')}
          onChange={(event) => setDraft(event.target.value)}
          className="min-h-20 text-body"
        />
        {replaced > 0 && draft.trim() !== '' && (
          <p role="status" className="text-meta font-semibold text-destructive">
            {t(`${base}.replaces`, { count: replaced })}
          </p>
        )}
        <div className="flex justify-between gap-2">
          {withNote > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onApply('');
                setOpen(false);
              }}
            >
              {t(`${base}.removeAll`, { count: withNote })}
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="button"
            size="sm"
            disabled={draft.trim() === ''}
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
          >
            {t(`${base}.apply`)}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
