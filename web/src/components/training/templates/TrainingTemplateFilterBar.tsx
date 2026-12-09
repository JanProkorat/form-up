import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { TrainingTemplateGoal } from '@/api/generated';
import { TRAINING_GOAL_ORDER } from '@/components/plan-templates/plan-template-tree';
import SingleSelectFilterPopover from '@/components/training/exercises/SingleSelectFilterPopover';
import { Input } from '@/components/ui/input';
import {
  MAX_DAYS_PER_WEEK,
  TRAINING_TEMPLATE_LENGTHS,
  type TrainingTemplateLength,
} from '@/hooks/useTrainingTemplateListParams';

export interface TrainingTemplateFilterValues {
  goal: TrainingTemplateGoal | null;
  length: TrainingTemplateLength | null;
  daysPerWeek: number | null;
  inUse: boolean | null;
}

type InUseValue = 'yes' | 'no';

interface Props {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  values: TrainingTemplateFilterValues;
  onGoalChange: (value: TrainingTemplateGoal | null) => void;
  onLengthChange: (value: TrainingTemplateLength | null) => void;
  onDaysPerWeekChange: (value: number | null) => void;
  onInUseChange: (value: boolean | null) => void;
}

const DAY_COUNTS = Array.from({ length: MAX_DAYS_PER_WEEK }, (_, index) => index + 1);

/** Search box and the Goal / Length / Days per week / In use pills. Presentational. */
export default function TrainingTemplateFilterBar({
  searchInput,
  onSearchInputChange,
  values,
  onGoalChange,
  onLengthChange,
  onDaysPerWeekChange,
  onInUseChange,
}: Props) {
  const { t } = useTranslation();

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
          placeholder={t('trainingTemplates.searchPlaceholder')}
          className="h-9 pl-9"
          aria-label={t('trainingTemplates.searchPlaceholder')}
        />
      </div>
      <SingleSelectFilterPopover
        label={t('trainingTemplates.filters.goal')}
        options={TRAINING_GOAL_ORDER.map((value) => ({ value, label: t(`trainingTemplates.goals.goal_${value}`) }))}
        selected={values.goal}
        onChange={onGoalChange}
      />
      <SingleSelectFilterPopover
        label={t('trainingTemplates.filters.length')}
        options={TRAINING_TEMPLATE_LENGTHS.map((value) => ({ value, label: t(`trainingTemplates.filters.lengthRange.${value}`) }))}
        selected={values.length}
        onChange={onLengthChange}
      />
      <SingleSelectFilterPopover
        label={t('trainingTemplates.filters.daysPerWeek')}
        options={DAY_COUNTS.map((count) => ({ value: String(count), label: t('trainingTemplates.table.days', { count }) }))}
        selected={values.daysPerWeek === null ? null : String(values.daysPerWeek)}
        onChange={(value) => onDaysPerWeekChange(value === null ? null : Number(value))}
      />
      <SingleSelectFilterPopover<InUseValue>
        label={t('trainingTemplates.filters.inUse')}
        options={[
          { value: 'yes', label: t('trainingTemplates.filters.inUseYes') },
          { value: 'no', label: t('trainingTemplates.filters.inUseNo') },
        ]}
        selected={values.inUse === null ? null : values.inUse ? 'yes' : 'no'}
        onChange={(value) => onInUseChange(value === null ? null : value === 'yes')}
      />
    </div>
  );
}
