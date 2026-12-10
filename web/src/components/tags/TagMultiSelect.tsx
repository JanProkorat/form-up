import { useState, type Ref } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import TagPill from '@/components/tags/TagPill';
import { cn } from '@/lib/utils';

export interface TagSelectOption {
  id: string;
  name: string;
  colorHex?: string | null;
}

interface Props {
  id?: string;
  tags: TagSelectOption[];
  selectedIds: string[];
  /** Called with the full desired selection. */
  onChange: (ids: string[]) => void;
  /** Asked for after the popover has closed; the parent opens its own create dialog. */
  onCreateClick: () => void;
  /** `neutral` shows grey chips and no colour dots (training); `colored` shows tag colours (food). */
  variant: 'neutral' | 'colored';
  /** Accessible name of the trigger. */
  triggerLabel: string;
  placeholder: string;
  emptyLabel: string;
  createLabel: string;
  /** Shown instead of the list while the tags load. */
  loadingLabel?: string;
  isLoading?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Locks the checkboxes while a write is in flight. */
  itemsDisabled?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
}

/** Presentational tag multi-select: chips in a full-width trigger, a checkbox list and a "create tag" entry. */
export default function TagMultiSelect({
  id,
  tags,
  selectedIds,
  onChange,
  onCreateClick,
  variant,
  triggerLabel,
  placeholder,
  emptyLabel,
  createLabel,
  loadingLabel,
  isLoading = false,
  disabled = false,
  invalid = false,
  itemsDisabled = false,
  triggerRef,
}: Props) {
  const [open, setOpen] = useState(false);
  const chosen = tags.filter((tag) => selectedIds.includes(tag.id));

  function toggle(tagId: string) {
    onChange(selectedIds.includes(tagId) ? selectedIds.filter((item) => item !== tagId) : [...selectedIds, tagId]);
  }

  function handleCreateClick() {
    setOpen(false);
    onCreateClick();
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          id={id}
          aria-label={triggerLabel}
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
              {chosen.map((tag) =>
                variant === 'colored' ? (
                  <TagPill key={tag.id} name={tag.name} colorHex={tag.colorHex} />
                ) : (
                  <span
                    key={tag.id}
                    className="inline-block max-w-full truncate rounded-md bg-tag-chip px-2 py-1 text-meta font-semibold text-tag-chip-foreground"
                  >
                    {tag.name}
                  </span>
                ),
              )}
            </span>
          ) : (
            <span className="truncate text-faint">{placeholder}</span>
          )}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        {isLoading ? (
          <p className="text-body text-muted-foreground">{loadingLabel}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {tags.length === 0 ? (
              <p className="text-body text-muted-foreground">{emptyLabel}</p>
            ) : (
              <ul className="flex max-h-64 flex-col gap-2.5 overflow-y-auto">
                {tags.map((tag) => (
                  <li key={tag.id}>
                    <label className="flex cursor-pointer items-center gap-2 text-body text-foreground">
                      <Checkbox
                        checked={selectedIds.includes(tag.id)}
                        disabled={itemsDisabled}
                        onCheckedChange={() => toggle(tag.id)}
                      />
                      {variant === 'colored' && (
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={tag.colorHex ? { backgroundColor: tag.colorHex } : undefined}
                          aria-hidden="true"
                        />
                      )}
                      {tag.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <Button type="button" variant="outline" size="sm" onClick={handleCreateClick}>
              <Plus className="size-3.5" aria-hidden="true" />
              {createLabel}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
