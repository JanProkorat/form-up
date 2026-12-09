import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { Display } from './Display';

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
    <Card padded style={styles.card}>
      <View style={styles.eyebrowRow}>
        {avatar}
        <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.eyebrow}>
          {eyebrow}
        </Text>
      </View>
      <View style={styles.titleRow}>
        <Display title size="doneTitle" accessibilityRole="header" style={styles.title}>
          {title}
        </Display>
        {figure ? (
          <View style={styles.figure} accessible accessibilityLabel={`${figure.value} ${figure.unit}`}>
            <Display size="todayHeroNumber">{figure.value}</Display>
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
    card: {
      padding: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
    },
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
      marginTop: theme.spacing.lg,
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
