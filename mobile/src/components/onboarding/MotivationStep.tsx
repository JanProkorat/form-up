import { StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { MOTIVATIONS, PLAN_EXPERIENCES } from '@/api/onboarding';
import type { Motivation } from '@/api/onboarding';
import { ChipList } from '@/components/onboarding/ChipList';
import { OptionTile } from '@/components/onboarding/OptionTile';
import type { OptionTone } from '@/components/onboarding/OptionTile';
import { SegmentPick } from '@/components/onboarding/SegmentPick';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import type { StepProps } from '@/components/onboarding/stepProps';
import { OptionCard } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const MOTIVATION_LOOKS: Record<Motivation, { symbol: SFSymbol; tone: OptionTone }> = {
  Appearance: { symbol: 'star', tone: 'brand' },
  Health: { symbol: 'heart', tone: 'brand' },
  Performance: { symbol: 'chart.line.uptrend.xyaxis', tone: 'training' },
  Confidence: { symbol: 'flame', tone: 'brand' },
};

export function MotivationStep({ form, openSheet }: StepProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { answers, set, setList } = form;

  const removeFrom = (key: 'blockers' | 'habits', index: number) =>
    setList(
      key,
      answers.lists[key].filter((_, at) => at !== index),
    );

  return (
    <StepBody>
      <StepGroup>
        <StepLabel label={t('onboarding.motivation.label')} />
        <View accessibilityRole="radiogroup" style={styles.cards}>
          {MOTIVATIONS.map((motivation) => (
            <OptionCard
              key={motivation}
              title={t(`onboarding.motivation.options.${motivation}`)}
              leading={
                <OptionTile symbol={MOTIVATION_LOOKS[motivation].symbol} tone={MOTIVATION_LOOKS[motivation].tone} />
              }
              selected={answers.motivation === motivation}
              onPress={() => set('motivation', motivation)}
            />
          ))}
        </View>
      </StepGroup>
      <StepGroup>
        <StepLabel label={t('onboarding.motivation.experienceLabel')} />
        <SegmentPick
          options={PLAN_EXPERIENCES.map((value) => ({
            value,
            label: t(`onboarding.motivation.experience.${value}`),
          }))}
          value={answers.planExperience}
          onChange={(value) => set('planExperience', value)}
        />
      </StepGroup>
      <ChipList
        label={t('onboarding.chips.blockers.label')}
        addLabel={t('onboarding.chips.blockers.add')}
        items={answers.lists.blockers}
        onRemove={(index) => removeFrom('blockers', index)}
        onAdd={() => openSheet('blockers')}
      />
      <ChipList
        label={t('onboarding.chips.habits.label')}
        addLabel={t('onboarding.chips.habits.add')}
        items={answers.lists.habits}
        onRemove={(index) => removeFrom('habits', index)}
        onAdd={() => openSheet('habits')}
      />
    </StepBody>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    cards: {
      gap: theme.spacing.xs,
    },
  });
