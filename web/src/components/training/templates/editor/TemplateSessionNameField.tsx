import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { MAX_SESSION_NAME_LENGTH } from '@/components/training/templates/editor/templateEditorModel';

interface Props {
  name: string;
  onChange: (name: string) => void;
  /** A session a drop just created: it opens as a focused input, and closed without a name it is removed. */
  isNew?: boolean;
  className?: string;
}

/**
 * A session's name: a heading with a rename button, or an input while renaming. A new session starts as the input;
 * the save button, Enter or leaving the field confirms a name, Escape restores the one before.
 */
export default function TemplateSessionNameField({ name, onChange, isNew = false, className }: Props) {
  const { t } = useTranslation();
  const hintId = useId();
  // The name when renaming started, to restore on Escape or when the field is left empty; null while showing the label.
  const [original, setOriginal] = useState<string | null>(isNew ? '' : null);
  const editing = original !== null;
  const empty = name.trim() === '';

  function confirm() {
    if (empty) {
      // A new session keeps asking (closing it removes it); an existing one goes back to its name.
      if (original) {
        onChange(original);
        setOriginal(null);
      }
      return;
    }
    if (name !== name.trim()) {
      onChange(name.trim());
    }
    setOriginal(null);
  }

  if (!editing) {
    return (
      <div className={cn('flex min-w-0 items-center gap-1', className)}>
        <h2 className="min-w-0 truncate font-display text-panel-title font-semibold text-ink" title={name}>
          {name}
        </h2>
        <button
          type="button"
          aria-label={t('trainingTemplates.editor.sessionView.rename', { name })}
          title={t('trainingTemplates.editor.sessionView.rename', { name })}
          onClick={() => setOriginal(name)}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const hint = empty
    ? t(isNew ? 'trainingTemplates.editor.sessionView.nameOrRemove' : 'trainingTemplates.editor.sessionView.nameRequired')
    : t('trainingTemplates.editor.sessionView.nameConfirm');
  return (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5', className)}>
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          value={name}
          required
          aria-label={t('trainingTemplates.editor.sessionView.name')}
          aria-invalid={empty}
          aria-describedby={hintId}
          // Renaming an existing name: Escape restores it instead of closing the popover around it.
          data-escape-local={original ? '' : undefined}
          placeholder={t('trainingTemplates.editor.sessionView.namePlaceholder')}
          maxLength={MAX_SESSION_NAME_LENGTH}
          className="h-9 font-display text-copy font-semibold"
          onChange={(event) => onChange(event.target.value)}
          onBlur={confirm}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              confirm();
            } else if (event.key === 'Escape' && original) {
              event.preventDefault();
              onChange(original);
              setOriginal(null);
            }
          }}
        />
        <button
          type="button"
          aria-label={t('trainingTemplates.editor.sessionView.saveName')}
          title={t('trainingTemplates.editor.sessionView.saveName')}
          disabled={empty}
          // Keeps focus in the field, so its blur does not confirm first and swap the button away mid-click.
          onMouseDown={(event) => event.preventDefault()}
          onClick={confirm}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Check className="size-4" aria-hidden="true" />
        </button>
      </div>
      <span id={hintId} className={cn('text-meta', empty && !isNew ? 'text-destructive' : 'text-muted-foreground')}>
        {hint}
      </span>
    </div>
  );
}
