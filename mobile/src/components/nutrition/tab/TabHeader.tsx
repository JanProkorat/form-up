import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { NutritionMenu } from '@/components/nutrition/tab/NutritionMenu';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type TabHeaderProps = {
  /** The "more" menu with the plans, recipes and shopping list; shown once a plan is published. */
  withShortcuts?: boolean;
};

/** Title of the Nutrition tab, with the menu button at the end once a plan is published. */
export function TabHeader({ withShortcuts = false }: TabHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <Text variant="mixH1" accessibilityRole="header" style={styles.title}>
        {t('tabs.nutrition')}
      </Text>
      {withShortcuts ? <NutritionMenu /> : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xxs,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
  });
