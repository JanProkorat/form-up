import { useTranslation } from 'react-i18next';
import type { TrainingTagDto } from '@/api/generated';
import FilterChip from '@/components/library/FilterChip';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface Props {
  tags: TrainingTagDto[];
  isPending?: boolean;
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  /** Most tags that can be selected at once; the rest are disabled. */
  max: number;
}

/** Multi-select over the caller's training tags, capped at `max` selections. Presentational: the tags come in as props. */
export default function TrainingTagFilterPopover({ tags, isPending = false, selectedTagIds, onChange, max }: Props) {
  const { t } = useTranslation();
  const atLimit = selectedTagIds.length >= max;

  function toggle(tagId: string) {
    onChange(selectedTagIds.includes(tagId) ? selectedTagIds.filter((id) => id !== tagId) : [...selectedTagIds, tagId]);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <FilterChip label={t('exercisesPage.filters.tags')} count={selectedTagIds.length} tone="training" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64">
        {isPending ? (
          <p className="text-body text-muted-foreground">{t('common.loading')}</p>
        ) : tags.length === 0 ? (
          <p className="text-body text-muted-foreground">{t('exercisesPage.filters.noTags')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="flex max-h-64 flex-col gap-2.5 overflow-y-auto">
              {tags.map((tag) => {
                const id = tag.id ?? '';
                const checked = selectedTagIds.includes(id);
                return (
                  <li key={id}>
                    <label className="flex cursor-pointer items-center gap-2 text-body text-foreground">
                      <Checkbox
                        checked={checked}
                        disabled={!checked && atLimit}
                        onCheckedChange={() => id && toggle(id)}
                      />
                      {tag.name}
                    </label>
                  </li>
                );
              })}
            </ul>
            {atLimit && (
              <p className="text-meta text-muted-foreground">{t('exercisesPage.filters.tagsLimit', { max })}</p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
