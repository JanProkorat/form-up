import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { TOTAL_STEPS } from '@/api/onboarding';
import type { ChipListKey } from '@/api/onboarding';
import { BasicsStep } from '@/components/onboarding/BasicsStep';
import { ChipSheet } from '@/components/onboarding/ChipSheet';
import { EatingStep } from '@/components/onboarding/EatingStep';
import { GoalStep } from '@/components/onboarding/GoalStep';
import { LifestyleStep } from '@/components/onboarding/LifestyleStep';
import { MotivationStep } from '@/components/onboarding/MotivationStep';
import { OnboardingHeader } from '@/components/onboarding/OnboardingHeader';
import { TrainingStep } from '@/components/onboarding/TrainingStep';
import { Text } from '@/components/Text';
import { Button, GhostNumber } from '@/components/ui';
import { useOnboardingForm } from '@/hooks/useOnboardingForm';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const STEPS = [GoalStep, BasicsStep, LifestyleStep, TrainingStep, EatingStep, MotivationStep];

const STEP_KEYS = ['goal', 'basics', 'lifestyle', 'training', 'eating', 'motivation'] as const;

/** The client's six-step questionnaire; the step is screen state, not a route. */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);
  const form = useOnboardingForm();
  const [sheetKey, setSheetKey] = useState<ChipListKey>('activities');
  const [sheetOpen, setSheetOpen] = useState(false);
  const { step, goBack } = form;

  // Hardware back goes to the previous step; on the first step it keeps its default.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step <= 1) return false;
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [step, goBack]);

  const StepComponent = STEPS[step - 1];
  const stepKey = STEP_KEYS[step - 1];

  const openSheet = (key: ChipListKey) => {
    setSheetKey(key);
    setSheetOpen(true);
  };

  // One line above Continue: why it is disabled, or why the last save failed.
  const status = form.failure
    ? { text: t(`onboarding.errors.${form.failure}`), error: true }
    : form.missing
      ? { text: t(`onboarding.hint.${form.missing}`), error: false }
      : null;

  return (
    <View style={styles.root}>
      <View style={styles.ghost} pointerEvents="none">
        <GhostNumber>{String(step).padStart(2, '0')}</GhostNumber>
      </View>
      <View style={styles.header}>
        <OnboardingHeader
          title={t(`onboarding.header.${stepKey}`)}
          step={step}
          total={TOTAL_STEPS}
          onBack={step > 1 ? () => goBack() : undefined}
        />
      </View>
      <ScrollView
        key={step}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
      >
        {step > 1 ? (
          <Text variant="mixBody" color="mu">
            {t(`onboarding.${stepKey}.subtitle`)}
          </Text>
        ) : null}
        <StepComponent form={form} openSheet={openSheet} />
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.status} accessibilityRole={status?.error ? 'alert' : undefined}>
          {status ? (
            <>
              {status.error ? null : (
                <SymbolView
                  name="flag"
                  weight="medium"
                  tintColor={theme.colors.mu}
                  size={theme.sizes.noteGlyph}
                  style={styles.statusIcon}
                />
              )}
              <Text variant="mixBody" color={status.error ? 'redI' : 'mu'} style={styles.statusText}>
                {status.text}
              </Text>
            </>
          ) : null}
        </View>
        <Button
          size="full"
          label={form.isLastStep ? t('onboarding.finish') : t('onboarding.continue')}
          onPress={form.advance}
          disabled={!form.valid || form.isPending}
        />
      </View>
      <ChipSheet
        visible={sheetOpen}
        title={t(`onboarding.chips.${sheetKey}.label`)}
        items={form.answers.lists[sheetKey]}
        onChange={(items) => form.setList(sheetKey, items)}
        onClose={() => setSheetOpen(false)}
      />
    </View>
  );
}

const makeStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    ghost: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: insets.bottom + theme.sizes.mixButtonFull,
      height: theme.typography.mixGhost.lineHeight + theme.sizes.mixGhostOffsetTop,
      overflow: 'hidden',
    },
    header: {
      paddingTop: insets.top + theme.spacing.safeAreaGap,
      paddingBottom: theme.spacing.md,
      paddingLeft: insets.left + theme.spacing.xxl,
      paddingRight: insets.right + theme.spacing.xxl,
    },
    scroll: {
      flex: 1,
    },
    content: {
      gap: theme.spacing.xl,
      paddingTop: theme.spacing.xs,
      paddingBottom: theme.spacing.xxl,
      paddingLeft: insets.left + theme.spacing.xxl,
      paddingRight: insets.right + theme.spacing.xxl,
    },
    footer: {
      gap: theme.spacing.md,
      paddingTop: theme.spacing.md,
      paddingBottom: Math.max(insets.bottom, theme.spacing.xl),
      paddingLeft: insets.left + theme.spacing.xxl,
      paddingRight: insets.right + theme.spacing.xxl,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: theme.spacing.xs,
      minHeight: theme.typography.mixBody.lineHeight * 2,
    },
    statusIcon: {
      marginTop: Math.max(0, (theme.typography.mixBody.lineHeight - theme.sizes.noteGlyph) / 2),
    },
    statusText: {
      flexShrink: 1,
      // Left, not centre: a wrapped hint fills the row, and centred lines drift away from the flag.
      textAlign: 'left',
    },
  });
