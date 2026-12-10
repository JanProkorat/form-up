import { Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type RecipeStepsProps = {
  count: number;
  /** Opens the steps screen. */
  onOpen: () => void;
  /** Opens cook mode; the pill is shown only when this is given. */
  onCookMode?: () => void;
};

/** "Steps · N" row of the recipe (board 09-04) with the Cook pill; the steps themselves live on their own screen. */
export function RecipeSteps({ count, onOpen, onCookMode }: RecipeStepsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Card padded style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('nutritionRecipe.steps.title')}, ${t('nutritionRecipe.steps.count', { count })}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.title, pressed && styles.pressed]}
      >
        <Text variant="mixSectionLabel" color="mu" accessibilityRole="header">
          {t('nutritionLibrary.recipe.stepsCount', { count })}
        </Text>
        <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
      </Pressable>
      {onCookMode ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('nutritionRecipe.steps.cookMode')}
          onPress={onCookMode}
          style={({ pressed }) => [styles.cook, pressed && styles.pressed]}
        >
          <SymbolView name="play.fill" tintColor={theme.colors.onAct} size={theme.sizes.stepGlyph} />
          <Text variant="mixButton" color="onAct">
            {t('nutritionRecipe.steps.cookMode')}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      padding: theme.spacing.roomy,
    },
    title: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    cook: {
      height: theme.sizes.buttonMedium,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.snug,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.act,
    },
  });
