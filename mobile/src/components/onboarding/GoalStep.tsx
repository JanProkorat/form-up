import { StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { GOALS, HORIZONS } from '@/api/onboarding';
import type { Goal } from '@/api/onboarding';
import { OptionTile } from '@/components/onboarding/OptionTile';
import type { OptionTone } from '@/components/onboarding/OptionTile';
import { SegmentPick } from '@/components/onboarding/SegmentPick';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import type { StepProps } from '@/components/onboarding/stepProps';
import { OptionCard } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const GOAL_LOOKS: Record<Goal, { symbol: SFSymbol; tone: OptionTone }> = {
  LoseFat: { symbol: 'flame', tone: 'brand' },
  GainMuscle: { symbol: 'dumbbell', tone: 'training' },
  Recomposition: { symbol: 'arrow.left.arrow.right', tone: 'training' },
  Fitness: { symbol: 'bolt', tone: 'training' },
  Health: { symbol: 'heart', tone: 'brand' },
  Maintain: { symbol: 'scalemass', tone: 'nutrition' },
  Performance: { symbol: 'chart.line.uptrend.xyaxis', tone: 'training' },
};

export function GoalStep({ form }: StepProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { answers, set } = form;

  return (
    <StepBody>
      <View accessibilityRole="radiogroup" style={styles.cards}>
        {GOALS.map((goal) => (
          <OptionCard
            key={goal}
            title={t(`onboarding.goal.options.${goal}.title`)}
            subtitle={t(`onboarding.goal.options.${goal}.hint`)}
            leading={<OptionTile symbol={GOAL_LOOKS[goal].symbol} tone={GOAL_LOOKS[goal].tone} />}
            selected={answers.goal === goal}
            onPress={() => set('goal', goal)}
          />
        ))}
      </View>
      <StepGroup>
        <StepLabel label={t('onboarding.goal.horizonLabel')} />
        <SegmentPick
          options={HORIZONS.map((value) => ({ value, label: t(`onboarding.goal.horizon.${value}`) }))}
          value={answers.horizon}
          onChange={(value) => set('horizon', value)}
        />
      </StepGroup>
    </StepBody>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    cards: {
      gap: theme.spacing.xs,
    },
  });
