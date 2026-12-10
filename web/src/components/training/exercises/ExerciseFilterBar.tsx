import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import {
  ExerciseCategory,
  ExerciseEquipment,
  ExerciseVisibility,
  MuscleGroup,
  type TrainingTagDto,
} from '@/api/generated';
import FilterDropdown from '@/components/library/FilterDropdown';
import ListChip from '@/components/library/ListChip';
import TrainingTagFilter from '@/components/library/TrainingTagFilter';
import { Input } from '@/components/ui/input';

export interface ExerciseFilterValues {
  bodyPart: MuscleGroup[];
  equipment: ExerciseEquipment[];
  category: ExerciseCategory[];
  owner: ExerciseVisibility[];
  tagIds: string[];
}

interface Props {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  values: ExerciseFilterValues;
  onBodyPartChange: (value: MuscleGroup[]) => void;
  onEquipmentChange: (value: ExerciseEquipment[]) => void;
  onCategoryChange: (value: ExerciseCategory[]) => void;
  onOwnerChange: (value: ExerciseVisibility[]) => void;
  onTagIdsChange: (tagIds: string[]) => void;
  /** Which optional filters this caller can use; the owner and tag filters are coach-only. */
  showOwner: boolean;
  showTags: boolean;
  tags: TrainingTagDto[];
  tagsPending: boolean;
  maxTags: number;
  /** Rendered at the end of the row, e.g. the New Exercise button. */
  action?: ReactNode;
}

/** Search box, filter pills and the muscle legend of the exercises page. Presentational: all state comes in as props. */
export default function ExerciseFilterBar({
  searchInput,
  onSearchInputChange,
  values,
  onBodyPartChange,
  onEquipmentChange,
  onCategoryChange,
  onOwnerChange,
  onTagIdsChange,
  showOwner,
  showTags,
  tags,
  tagsPending,
  maxTags,
  action,
}: Props) {
  const { t } = useTranslation();

  const bodyPartOptions = Object.values(MuscleGroup).map((value) => ({
    value,
    label: t(`enums.muscleGroup.${value}`),
  }));
  const equipmentOptions = Object.values(ExerciseEquipment).map((value) => ({
    value,
    label: t(`enums.equipment.${value}`),
  }));
  const categoryOptions = Object.values(ExerciseCategory).map((value) => ({
    value,
    label: t(`enums.category.${value}`),
  }));
  const ownerOptions = [
    { value: ExerciseVisibility.System, label: t('library.badge.system') },
    { value: ExerciseVisibility.Mine, label: t('library.badge.mine') },
    { value: ExerciseVisibility.Shared, label: t('library.badge.shared') },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-40 max-w-search flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder={t('exercisesPage.searchPlaceholder')}
            className="h-9 pl-9"
            aria-label={t('exercisesPage.searchPlaceholder')}
          />
        </div>
        <FilterDropdown
          tone="training"
          label={t('exercisesPage.filters.bodyPart')}
          options={bodyPartOptions}
          selected={values.bodyPart}
          onChange={onBodyPartChange}
        />
        <FilterDropdown
          tone="training"
          label={t('exercisesPage.filters.equipment')}
          options={equipmentOptions}
          selected={values.equipment}
          onChange={onEquipmentChange}
        />
        <FilterDropdown
          tone="training"
          label={t('exercisesPage.filters.category')}
          options={categoryOptions}
          selected={values.category}
          onChange={onCategoryChange}
        />
        {showOwner && (
          <FilterDropdown
            tone="training"
            label={t('exercisesPage.filters.owner')}
            options={ownerOptions}
            selected={values.owner}
            onChange={onOwnerChange}
          />
        )}
        {showTags && (
          <TrainingTagFilter
            tags={tags}
            isPending={tagsPending}
            selectedTagIds={values.tagIds}
            onChange={onTagIdsChange}
            max={maxTags}
          />
        )}
        {action && <div className="ml-auto flex items-center gap-3">{action}</div>}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-body text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <ListChip emphasis="filled">{t(`enums.muscleGroup.${MuscleGroup.Quadriceps}`)}</ListChip>
          {t('exercisesPage.legend.main')}
        </span>
        <span className="inline-flex items-center gap-2">
          <ListChip emphasis="outline">{t(`enums.muscleGroup.${MuscleGroup.Abs}`)}</ListChip>
          {t('exercisesPage.legend.alsoWorked')}
        </span>
      </div>
    </div>
  );
}
