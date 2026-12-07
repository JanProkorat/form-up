import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { ExerciseDifficulty, MuscleGroup, SessionOwnerTab, WorkoutFormat } from '@/api/generated';
import LibraryOwnerTabs, { type LibraryOwnerTab } from '@/components/library/LibraryOwnerTabs';
import SingleSelectFilterPopover from '@/components/training/exercises/SingleSelectFilterPopover';
import { FORMAT_NAME_KEYS, WORKOUT_FORMATS } from '@/components/training/workouts/workoutFormatModel';
import { Input } from '@/components/ui/input';
import { SESSION_TIME_RANGES, type SessionTimeRange } from '@/hooks/useSessionListParams';

export interface SessionFilterValues {
  owner: SessionOwnerTab;
  bodyPart: MuscleGroup | null;
  format: WorkoutFormat | null;
  level: ExerciseDifficulty | null;
  time: SessionTimeRange | null;
}

export type SessionTabCounts = Record<SessionOwnerTab, number | undefined>;

interface Props {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  values: SessionFilterValues;
  counts: SessionTabCounts;
  onOwnerChange: (value: SessionOwnerTab) => void;
  onBodyPartChange: (value: MuscleGroup | null) => void;
  onFormatChange: (value: WorkoutFormat | null) => void;
  onLevelChange: (value: ExerciseDifficulty | null) => void;
  onTimeChange: (value: SessionTimeRange | null) => void;
  /** Rendered at the end of the row, e.g. the New session button. */
  action?: ReactNode;
}

const TABS: readonly LibraryOwnerTab<SessionOwnerTab>[] = [
  { tab: SessionOwnerTab.All, labelKey: 'sessionsPage.tabs.all' },
  { tab: SessionOwnerTab.Mine, labelKey: 'sessionsPage.tabs.mine' },
  { tab: SessionOwnerTab.Public, labelKey: 'sessionsPage.tabs.public' },
];

/** Search box, Body part / Format / Level / Time pills and the library tabs with counts. Presentational. */
export default function SessionFilterBar({
  searchInput,
  onSearchInputChange,
  values,
  counts,
  onOwnerChange,
  onBodyPartChange,
  onFormatChange,
  onLevelChange,
  onTimeChange,
  action,
}: Props) {
  const { t } = useTranslation();

  const bodyPartOptions = Object.values(MuscleGroup).map((value) => ({
    value,
    label: t(`enums.muscleGroup.${value}`),
  }));
  const formatOptions = WORKOUT_FORMATS.map((value) => ({ value, label: t(FORMAT_NAME_KEYS[value]) }));
  const levelOptions = Object.values(ExerciseDifficulty).map((value) => ({
    value,
    label: t(`enums.difficulty.${value}`),
  }));
  const timeOptions = SESSION_TIME_RANGES.map((value) => ({ value, label: t(`sessionsPage.filters.timeRange.${value}`) }));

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
          placeholder={t('sessionsPage.searchPlaceholder')}
          className="h-9 pl-9"
          aria-label={t('sessionsPage.searchPlaceholder')}
        />
      </div>
      <SingleSelectFilterPopover
        label={t('sessionsPage.filters.bodyPart')}
        options={bodyPartOptions}
        selected={values.bodyPart}
        onChange={onBodyPartChange}
      />
      <SingleSelectFilterPopover
        label={t('sessionsPage.filters.format')}
        options={formatOptions}
        selected={values.format}
        onChange={onFormatChange}
      />
      <SingleSelectFilterPopover
        label={t('sessionsPage.filters.level')}
        options={levelOptions}
        selected={values.level}
        onChange={onLevelChange}
      />
      <SingleSelectFilterPopover
        label={t('sessionsPage.filters.time')}
        options={timeOptions}
        selected={values.time}
        onChange={onTimeChange}
      />

      <div className="ml-auto flex flex-wrap items-center gap-3">
        <LibraryOwnerTabs
          tabs={TABS}
          value={values.owner}
          onChange={onOwnerChange}
          counts={counts}
          groupLabelKey="sessionsPage.tabs.label"
        />
        {action}
      </div>
    </div>
  );
}
