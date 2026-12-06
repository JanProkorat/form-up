import { useId, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Dumbbell, GripVertical, Loader2, StickyNote, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DraftExercise } from '@/components/training/workouts/editor/workoutEditorModel';
import { cn } from '@/lib/utils';

interface ThumbProps {
  imageUrl?: string;
  className?: string;
}

/** A small exercise tile: the library thumbnail when known, a dumbbell otherwise. */
export function ExerciseThumb({ imageUrl, className }: ThumbProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground', className)}
    >
      {imageUrl ? <img src={imageUrl} alt="" className="size-full object-cover" /> : <Dumbbell className="size-4" />}
    </span>
  );
}

interface Props {
  exercise: DraftExercise;
  readOnly: boolean;
  /** The sortable handle ref, so the grip drags the row. */
  handleRef?: Ref<HTMLButtonElement>;
  noteInvalid: boolean;
  onNoteChange: (notes: string) => void;
  onRemove: () => void;
  /** Set when the row is an exercise copy: the owner can turn it into an exercise of their own. */
  copy?: {
    /** Unsaved edits block the save, with a hint saying so. */
    saveBlocked: boolean;
    saving: boolean;
    onSave: () => void;
  };
}

/**
 * The identity part of an exercise row: grip, tile, name, the per-exercise note and the remove button. A copy row
 * shows a "Copy" chip and "Save as my exercise" instead of anything that opens an exercise.
 */
export default function ExerciseCell({ exercise, readOnly, handleRef, noteInvalid, onNoteChange, onRemove, copy }: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const hintId = useId();
  const hasNote = exercise.notes.trim() !== '';
  const name = exercise.exerciseName;

  return (
    <div className="flex min-w-52 flex-1 basis-52 items-start gap-2">
      {!readOnly && (
        <button
          ref={handleRef}
          type="button"
          aria-label={t('workoutsPage.editor.row.reorder', { name })}
          className="mt-1 flex size-5 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      )}
      <ExerciseThumb />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-copy font-semibold text-ink">{name}</span>
          {copy && (
            <span className="shrink-0 rounded-md bg-tag-chip px-2 py-0.5 text-meta font-semibold text-tag-chip-foreground">
              {t('workoutsPage.editor.copy.chip')}
            </span>
          )}
        </span>
        {copy && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={copy.saveBlocked || copy.saving}
              aria-describedby={copy.saveBlocked ? hintId : undefined}
              onClick={copy.onSave}
            >
              {copy.saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t('workoutsPage.editor.copy.save')}
            </Button>
            {copy.saveBlocked && (
              <span id={hintId} className="text-meta text-muted-foreground">
                {t('workoutsPage.editor.copy.saveFirst')}
              </span>
            )}
          </div>
        )}
        {editing && !readOnly ? (
          <Input
            autoFocus
            value={exercise.notes}
            aria-label={t('workoutsPage.editor.row.noteLabel', { name })}
            aria-invalid={noteInvalid}
            placeholder={t('workoutsPage.editor.row.notePlaceholder')}
            maxLength={1000}
            className="h-7 text-body"
            onChange={(event) => onNoteChange(event.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault();
                setEditing(false);
              }
            }}
          />
        ) : hasNote ? (
          <button
            type="button"
            disabled={readOnly}
            aria-label={t('workoutsPage.editor.row.editNote', { name })}
            onClick={() => setEditing(true)}
            className="flex w-fit max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-left text-body text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default"
          >
            <StickyNote className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{exercise.notes}</span>
          </button>
        ) : (
          !readOnly && (
            <button
              type="button"
              aria-label={t('workoutsPage.editor.row.addNoteFor', { name })}
              onClick={() => setEditing(true)}
              className="flex w-fit items-center gap-1.5 rounded-md text-meta font-semibold text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <StickyNote className="size-3" aria-hidden="true" />
              {t('workoutsPage.editor.row.addNote')}
            </button>
          )
        )}
      </div>
      {!readOnly && (
        <button
          type="button"
          aria-label={t('workoutsPage.editor.row.remove', { name })}
          onClick={onRemove}
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
