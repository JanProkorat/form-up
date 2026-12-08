import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import {
  ExerciseEquipment,
  MuscleGroup,
  WorkoutFormat,
  WorkoutOwnerTab,
  type TrainingTagDto,
} from '@/api/generated';
import LibraryOwnerTabs from '@/components/library/LibraryOwnerTabs';
import TrainingTagFilterPopover from '@/components/library/TrainingTagFilterPopover';
import ViewModeToggle from '@/components/library/ViewModeToggle';
import SingleSelectFilterPopover from '@/components/training/exercises/SingleSelectFilterPopover';
import { FORMAT_NAME_KEYS, WORKOUT_FORMATS } from '@/components/training/workouts/workoutFormatModel';
import { Input } from '@/components/ui/input';
import type { ViewMode } from '@/hooks/useViewMode';
import type { WorkoutTabCounts } from '@/hooks/useWorkoutsQueries';

export interface WorkoutFilterValues {
  owner: WorkoutOwnerTab;
  bodyPart: MuscleGroup | null;
  format: WorkoutFormat | null;
  equipment: ExerciseEquipment | null;
  tagIds: string[];
}

interface Props {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  values: WorkoutFilterValues;
  counts: WorkoutTabCounts;
  onOwnerChange: (value: WorkoutOwnerTab) => void;
  onBodyPartChange: (value: MuscleGroup | null) => void;
  onFormatChange: (value: WorkoutFormat | null) => void;
  onEquipmentChange: (value: ExerciseEquipment | null) => void;
  onTagIdsChange: (tagIds: string[]) => void;
  tags: TrainingTagDto[];
  tagsPending: boolean;
  maxTags: number;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  /** Rendered at the end of the row, e.g. the New workout button. */
  action?: ReactNode;
}

const TABS: { tab: WorkoutOwnerTab; labelKey: string }[] = [
  { tab: WorkoutOwnerTab.All, labelKey: 'workoutsPage.tabs.all' },
  { tab: WorkoutOwnerTab.Mine, labelKey: 'workoutsPage.tabs.mine' },
  { tab: WorkoutOwnerTab.Public, labelKey: 'workoutsPage.tabs.public' },
];

/** Search box, filter pills, library tabs with counts and the layout toggle. Presentational: all state comes in as props. */
export default function WorkoutFilterBar({
  searchInput,
  onSearchInputChange,
  values,
  counts,
  onOwnerChange,
  onBodyPartChange,
  onFormatChange,
  onEquipmentChange,
  onTagIdsChange,
  tags,
  tagsPending,
  maxTags,
  viewMode,
  onViewModeChange,
  action,
}: Props) {
  const { t } = useTranslation();

  const bodyPartOptions = Object.values(MuscleGroup).map((value) => ({
    value,
    label: t(`enums.muscleGroup.${value}`),
  }));
  const formatOptions = WORKOUT_FORMATS.map((value) => ({ value, label: t(FORMAT_NAME_KEYS[value]) }));
  const equipmentOptions = Object.values(ExerciseEquipment).map((value) => ({
    value,
    label: t(`enums.equipment.${value}`),
  }));

  return (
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
          placeholder={t('workoutsPage.searchPlaceholder')}
          className="h-9 pl-9"
          aria-label={t('workoutsPage.searchPlaceholder')}
        />
      </div>
      <SingleSelectFilterPopover
        label={t('workoutsPage.filters.bodyPart')}
        options={bodyPartOptions}
        selected={values.bodyPart}
        onChange={onBodyPartChange}
      />
      <SingleSelectFilterPopover
        label={t('workoutsPage.filters.format')}
        options={formatOptions}
        selected={values.format}
        onChange={onFormatChange}
      />
      <SingleSelectFilterPopover
        label={t('workoutsPage.filters.equipment')}
        options={equipmentOptions}
        selected={values.equipment}
        onChange={onEquipmentChange}
      />
      <TrainingTagFilterPopover
        tags={tags}
        isPending={tagsPending}
        selectedTagIds={values.tagIds}
        onChange={onTagIdsChange}
        max={maxTags}
      />

      <div className="ml-auto flex flex-wrap items-center gap-3">
        <LibraryOwnerTabs
          tabs={TABS}
          value={values.owner}
          onChange={onOwnerChange}
          counts={counts}
          groupLabelKey="workoutsPage.tabs.label"
        />
        <ViewModeToggle value={viewMode} onChange={onViewModeChange} />
        {action}
      </div>
    </div>
  );
}
