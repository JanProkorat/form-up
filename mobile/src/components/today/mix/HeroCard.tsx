import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type HeroCardProps = {
  avatar: ReactNode;
  /** Small caps line beside the avatar. */
  eyebrow: string;
  /** Big condensed title. */
  title: string;
  /** Button on the right of the title. */
  action?: ReactNode;
  /** Large figure on the right of the title, such as the days to go. */
  figure?: { value: string; unit: string };
};

/** The top card of a Today state: who or what, the headline and its one action (board `.dr`). */
export function HeroCard({ avatar, eyebrow, title, action, figure }: HeroCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Card padded>
      <View style={styles.eyebrowRow}>
        {avatar}
        <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.eyebrow}>
          {eyebrow}
        </Text>
      </View>
      <View style={styles.titleRow}>
        <Text variant="mixDl" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {figure ? (
          <View style={styles.figure} accessible accessibilityLabel={`${figure.value} ${figure.unit}`}>
            <Text variant="mixNum">{figure.value}</Text>
            <Text variant="mixSectionLabel" color="mu">
              {figure.unit}
            </Text>
          </View>
        ) : null}
        {action}
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    eyebrow: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      marginTop: theme.spacing.md,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.xxs,
    },
  });
