import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { getErrorStatus } from '@/api/errors';
import { isNutritionId } from '@/api/nutrition';
import { formatWhole } from '@/components/nutrition/meal/format';
import { DetailState } from '@/components/nutrition/meal/DetailState';
import { ScreenBar } from '@/components/nutrition/plan/ScreenBar';
import { canCook, normalizeSteps } from '@/components/nutrition/recipe/steps';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { Button } from '@/components/ui';
import { useRecipeDetail } from '@/hooks/useRecipeDetail';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** The preparation steps of one recipe (board 10-04), with the Cook button that opens cook mode. */
export default function RecipeStepsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{ recipeId?: string }>();
  const recipeId = typeof params.recipeId === 'string' ? params.recipeId : '';
  const valid = isNutritionId(recipeId);
  const query = useRecipeDetail(recipeId, valid);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!valid || query.isPending || query.data === undefined) {
    const notFound = !valid || (query.isError && getErrorStatus(query.error) === 404);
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

  const recipe = query.data;
  const steps = normalizeSteps(recipe.steps);

  return (
    <Screen scroll gutter={theme.spacing.xl} topGap={theme.spacing.safeAreaGap} bottomInset={theme.spacing.huge} contentStyle={styles.content}>
      <ScreenBar title={recipe.name ?? ''} backLabel={t('onboarding.back')} onBack={goBack} />
      <View style={styles.head}>
        <Text variant="mixH2" accessibilityRole="header">
          {t('nutritionLibrary.recipe.stepsCount', { count: steps.length })}
        </Text>
        {canCook(steps) && recipe.recipeId ? (
          <Button
            label={t('nutritionRecipe.steps.cookMode')}
            size="small"
            icon={<SymbolView name="play.fill" tintColor={theme.colors.onAct} size={theme.sizes.stepGlyph} />}
            onPress={() =>
              router.push({ pathname: '/nutrition/cook/[recipeId]', params: { recipeId: recipe.recipeId ?? '' } })
            }
          />
        ) : null}
      </View>
      {steps.length === 0 ? (
        <Text variant="mixBody" color="mu">
          {t('nutritionLibrary.recipe.noSteps')}
        </Text>
      ) : (
        <Card padded style={styles.card}>
          {steps.map((step, index) => (
            <View key={index} style={[styles.row, index > 0 && styles.divided]}>
              <View style={styles.badge}>
                <Text variant="mixPill" color="ink">
                  {index + 1}
                </Text>
              </View>
              <View style={styles.copy}>
                {step.title ? <Text variant="mixRowTitle">{step.title}</Text> : null}
                {step.description ? <Text variant="mixBody">{step.description}</Text> : null}
                {step.minutes !== undefined ? (
                  <Text variant="mixSectionLabel" color="mu">
                    {t('nutritionRecipe.minutes', { value: formatWhole(i18n.language, step.minutes) })}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    card: {
      padding: theme.spacing.roomy,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
    },
    divided: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    badge: {
      width: theme.sizes.listIcon,
      height: theme.sizes.listIcon,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
    },
    copy: {
      flex: 1,
      gap: theme.spacing.hair,
    },
  });
