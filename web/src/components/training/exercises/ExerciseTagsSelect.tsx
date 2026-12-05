import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Plus } from 'lucide-react';
import type { TrainingTagDto } from '@/api/generated';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Props {
  id?: string;
  /** The caller's tags. */
  tags: TrainingTagDto[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Creates a tag from the typed name. The parent owns the request and what happens on a duplicate name. */
  onCreate: (name: string) => Promise<void>;
  isCreating: boolean;
  invalid?: boolean;
  disabled?: boolean;
}

/** The coach's own tags on an exercise: a multi-select with an inline "create tag" row. */
export default function ExerciseTagsSelect({
  id,
  tags,
  selectedIds,
  onChange,
  onCreate,
  isCreating,
  invalid = false,
  disabled = false,
}: Props) {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');

  const chosen = tags.filter((tag) => tag.id && selectedIds.includes(tag.id));

  function toggle(tagId: string) {
    onChange(selectedIds.includes(tagId) ? selectedIds.filter((item) => item !== tagId) : [...selectedIds, tagId]);
  }

  async function create() {
    const name = newName.trim();
    if (name === '' || isCreating) {
      return;
    }
    await onCreate(name);
    setNewName('');
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={t('exercisesPage.drawer.tags.label')}
          disabled={disabled}
          data-invalid={invalid ? 'true' : undefined}
          className={cn(
            'flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-field border border-input bg-background px-3 py-1 text-left text-copy text-foreground shadow-none outline-none transition-[color,box-shadow]',
            'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
            invalid && 'border-error ring-3 ring-error/20',
          )}
        >
          {chosen.length > 0 ? (
            <span className="flex min-w-0 flex-wrap gap-1.5">
              {chosen.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-block max-w-full truncate rounded-md bg-tag-chip px-2 py-1 text-meta font-semibold text-tag-chip-foreground"
                >
                  {tag.name}
                </span>
              ))}
            </span>
          ) : (
            <span className="truncate text-faint">{t('exercisesPage.drawer.tags.placeholder')}</span>
          )}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <div className="flex flex-col gap-3">
          {tags.length === 0 ? (
            <p className="text-body text-muted-foreground">{t('exercisesPage.drawer.tags.empty')}</p>
          ) : (
            <ul className="flex max-h-48 flex-col gap-2.5 overflow-y-auto">
              {tags.map((tag) => (
                <li key={tag.id}>
                  <label className="flex cursor-pointer items-center gap-2 text-body text-foreground">
                    <Checkbox
                      checked={Boolean(tag.id) && selectedIds.includes(tag.id ?? '')}
                      onCheckedChange={() => tag.id && toggle(tag.id)}
                    />
                    {tag.name}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-2">
            <Input
              value={newName}
              aria-label={t('exercisesPage.drawer.tags.newName')}
              placeholder={t('exercisesPage.drawer.tags.newName')}
              maxLength={50}
              className="h-8 flex-1 text-body"
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void create();
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isCreating || newName.trim() === ''}
              onClick={() => void create()}
            >
              <Plus aria-hidden="true" />
              {t('exercisesPage.drawer.tags.create')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
