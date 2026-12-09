import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

export type MacroBadgeKey = 'protein' | 'carbs' | 'fat' | 'fiber';

export type MacroBadgeProps = {
  macro: MacroBadgeKey;
};

const colourOf: Record<MacroBadgeKey, keyof Colors> = {
  protein: 'macroProtein',
  carbs: 'macroCarbs',
  fat: 'macroFat',
  fiber: 'macroFiber',
};

/**
 * Round macro badge in the macro's own colour with its letter (cs B/S/T/V, de E/K/F/B, en P/C/F/Fb).
 * Everywhere but the Nutrition tab, which spells the macros out in full.
 */
export function MacroBadge({ macro }: MacroBadgeProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);

  return (
    <View
      accessible
      accessibilityLabel={t(`nutritionMeal.macros.${macro}`)}
      style={[styles.badge, { backgroundColor: theme.colors[colourOf[macro]] }]}
    >
      <Text variant="mixPill" color="onAccent" allowFontScaling={false}>
        {t(`nutritionDay.macroLetter.${macro}`)}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    badge: {
      width: theme.sizes.roleBadge,
      height: theme.sizes.roleBadge,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
