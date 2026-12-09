import { Image, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { ClientRecipeListItem } from '@/api/generated';
import { totalMinutes } from '@/components/nutrition/recipes/model';
import { Text } from '@/components/Text';
import { dietColours, opacity as opacityTokens, useTheme } from '@/theme';
import type { Theme } from '@/theme';

type RecipeCardProps = {
  recipe: ClientRecipeListItem;
  /** Show the "This week" badge (This plan view). */
  showThisWeek: boolean;
  onPress: () => void;
};

/** One recipe (board 09-03): image or a bowl placeholder, the name, "kcal · min" and a dot per diet. */
export function RecipeCard({ recipe, showThisWeek, onPress }: RecipeCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const name = recipe.name ?? '';
  const minutes = totalMinutes(recipe);
  const meta = [
    recipe.kcal ? t('nutritionRecipes.kcal', { value: Math.round(recipe.kcal) }) : undefined,
    minutes > 0 ? t('nutritionRecipes.minutes', { value: minutes }) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('nutritionRecipes.openRecipe', { name })}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.imageBox}>
        {recipe.imageUrl ? (
          <Image source={{ uri: recipe.imageUrl }} style={styles.image} accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.placeholder}>
            <SymbolView name="fork.knife" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.recipeCardGlyph} />
          </View>
        )}
        {showThisWeek && recipe.isThisWeek ? (
          <View style={styles.badge}>
            <Text variant="mixPill" color="ink" style={styles.badgeText}>
              {t('nutritionRecipes.thisWeek')}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="mixRowTitle" numberOfLines={2}>
        {name}
      </Text>
      {meta ? (
        <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
      {(recipe.dietaryPreferences ?? []).length > 0 ? (
        <View style={styles.dots}>
          {(recipe.dietaryPreferences ?? []).map((diet) => (
            <View key={diet} style={[styles.dot, { backgroundColor: dietColours[diet] }]} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flex: 1,
      gap: theme.spacing.xs,
    },
    pressed: {
      opacity: opacityTokens.pressed,
    },
    imageBox: {
      aspectRatio: theme.sizes.recipeCardRatio,
      borderRadius: theme.radii.mixCard,
      overflow: 'hidden',
      backgroundColor: theme.colors.soft,
    },
    image: {
      width: '100%',
      height: '100%',
    },
    placeholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
    },
    badge: {
      position: 'absolute',
      top: theme.spacing.xs,
      left: theme.spacing.xs,
      height: theme.sizes.mixChipSmall - theme.spacing.xxs,
      paddingHorizontal: theme.spacing.md,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.sf,
    },
    badgeText: {
      textTransform: 'uppercase',
    },
    dots: {
      flexDirection: 'row',
      gap: theme.spacing.xs,
    },
    dot: {
      width: theme.sizes.mixTagDot,
      height: theme.sizes.mixTagDot,
      borderRadius: theme.radii.pill,
    },
  });
