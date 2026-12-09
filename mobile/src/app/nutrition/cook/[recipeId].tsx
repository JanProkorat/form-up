import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorStatus } from '@/api/errors';
import type { GetRecipeResponse } from '@/api/generated';
import { isNutritionId } from '@/api/nutrition';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { RoundIconButton } from '@/components/nutrition/plan/ScreenBar';
import { StepTimerPill } from '@/components/nutrition/recipe/cook/StepTimerPill';
import { normalizeSteps } from '@/components/nutrition/recipe/steps';
import type { RecipeStep } from '@/components/nutrition/recipe/steps';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, GhostNumber, ProgressSegments } from '@/components/ui';
import { useRecipeDetail } from '@/hooks/useRecipeDetail';
import { useStepTimers } from '@/hooks/useStepTimers';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Cooks a recipe one step at a time (board 09-05), with optional timers; the screen stays on while it is open. */
export default function CookModeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ recipeId?: string; portions?: string }>();
  const recipeId = typeof params.recipeId === 'string' ? params.recipeId : '';
  const valid = isNutritionId(recipeId);
  const query = useRecipeDetail(recipeId, valid);
  const goBack = () => router.back();
  useKeepAwake();

  const steps = normalizeSteps(query.data?.steps);

  if (!valid || query.isPending || query.data === undefined || steps.length === 0) {
    const notFound =
      !valid || (query.data !== undefined && steps.length === 0) || (query.isError && getErrorStatus(query.error) === 404);
    const pending = valid && query.isPending;
    return (
      <DetailState
        kind={pending ? 'pending' : notFound ? 'notFound' : isOfflineEmpty(query) ? 'offline' : 'error'}
        title={notFound ? t('nutritionRecipe.notFound.title') : t('nutritionRecipe.error.title')}
        body={notFound ? t('nutritionRecipe.notFound.body') : t('nutritionRecipe.error.body')}
        onBack={goBack}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return <CookModeContent recipe={query.data} steps={steps} onExit={goBack} />;
}

type CookModeContentProps = {
  recipe: GetRecipeResponse;
  steps: RecipeStep[];
  onExit: () => void;
};

function CookModeContent({ recipe, steps, onExit }: CookModeContentProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  const { start, viewOf } = useStepTimers();
  const [current, setCurrent] = useState(0);
  const last = current >= steps.length - 1;
  const step = steps[current];

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} contentStyle={styles.content}>
      <View style={styles.bar}>
        <RoundIconButton symbol="xmark" label={t('nutritionRecipe.cook.back')} onPress={onExit} />
        <Text variant="mixH2" numberOfLines={1} style={styles.name}>
          {recipe.name ?? ''}
        </Text>
        <Text variant="mixSectionLabel" color="mu" accessibilityLiveRegion="polite">
          {t('nutritionRecipe.cook.progress', { current: current + 1, total: steps.length })}
        </Text>
      </View>
      <ProgressSegments total={steps.length} filled={current + 1} />

      <View style={styles.stage}>
        <GhostNumber>{current + 1}</GhostNumber>
        {step.title ? (
          <Text variant="mixH1" accessibilityRole="header">
            {step.title}
          </Text>
        ) : null}
        {step.description ? <Text variant="mixBody">{step.description}</Text> : null}
        {step.minutes !== undefined ? (
          <StepTimerPill minutes={step.minutes} timer={viewOf(current)} onStart={() => start(current, step.minutes ?? 0)} />
        ) : null}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.xl }]}>
        <Button
          label={t('nutritionLibrary.cook.back')}
          variant="soft"
          size="full"
          disabled={current === 0}
          onPress={() => setCurrent((index) => Math.max(0, index - 1))}
          style={styles.half}
        />
        <Button
          label={last ? t('nutritionRecipe.cook.finish') : t('nutritionRecipe.cook.next')}
          size="full"
          onPress={() => (last ? onExit() : setCurrent((index) => index + 1))}
          style={styles.half}
        />
      </View>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      flex: 1,
      gap: theme.spacing.lg,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
    stage: {
      flex: 1,
      gap: theme.spacing.lg,
      paddingTop: theme.spacing.xl,
    },
    footer: {
      flexDirection: 'row',
      gap: theme.spacing.md,
    },
    half: {
      flex: 1,
    },
  });
