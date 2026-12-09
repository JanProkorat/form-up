import { useTranslation } from 'react-i18next';

import { CURRENT_FREQUENCIES, DESIRED_DAYS, GYM_ACCESS, LIMITS } from '@/api/onboarding';
import { ChipList } from '@/components/onboarding/ChipList';
import { NumberScale } from '@/components/onboarding/NumberScale';
import { SegmentPick } from '@/components/onboarding/SegmentPick';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import type { StepProps } from '@/components/onboarding/stepProps';

const NO_READOUT = '–';

export function TrainingStep({ form, openSheet }: StepProps) {
  const { t } = useTranslation();
  const { answers, set, setList } = form;
  const { fitness } = answers;

  const removeFrom = (key: 'activities' | 'injuries', index: number) =>
    setList(
      key,
      answers.lists[key].filter((_, at) => at !== index),
    );

  return (
    <StepBody>
      <StepGroup>
        <StepLabel label={t('onboarding.training.currentLabel')} />
        <SegmentPick
          options={CURRENT_FREQUENCIES.map((value) => ({
            value,
            label: t(`onboarding.training.current.${value}`),
          }))}
          value={answers.currentFrequency}
          onChange={(value) => set('currentFrequency', value)}
        />
      </StepGroup>
      <StepGroup>
        <StepLabel label={t('onboarding.training.daysLabel')} />
        <SegmentPick
          options={DESIRED_DAYS.map((value) => ({ value, label: String(value) }))}
          value={answers.desiredDays}
          onChange={(value) => set('desiredDays', value)}
        />
      </StepGroup>
      <StepGroup>
        <StepLabel
          label={t('onboarding.training.fitnessLabel')}
          aside={`${fitness ?? NO_READOUT} / ${LIMITS.fitness.max}`}
        />
        <NumberScale
          min={LIMITS.fitness.min}
          max={LIMITS.fitness.max}
          value={fitness}
          onChange={(value) => set('fitness', value)}
          accessibilityLabel={t('onboarding.training.fitnessLabel')}
          low={t('onboarding.training.fitnessLow')}
          high={t('onboarding.training.fitnessHigh')}
        />
      </StepGroup>
      <StepGroup>
        <StepLabel label={t('onboarding.training.gymLabel')} aside={t('onboarding.optional')} />
        <SegmentPick
          options={GYM_ACCESS.map((value) => ({ value, label: t(`onboarding.training.gym.${value}`) }))}
          value={answers.gymAccess}
          onChange={(value) => set('gymAccess', value)}
        />
      </StepGroup>
      <ChipList
        label={t('onboarding.chips.activities.label')}
        addLabel={t('onboarding.chips.activities.add')}
        items={answers.lists.activities}
        onRemove={(index) => removeFrom('activities', index)}
        onAdd={() => openSheet('activities')}
      />
      <ChipList
        label={t('onboarding.chips.injuries.label')}
        addLabel={t('onboarding.chips.injuries.add')}
        items={answers.lists.injuries}
        onRemove={(index) => removeFrom('injuries', index)}
        onAdd={() => openSheet('injuries')}
      />
    </StepBody>
  );
}
