import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Card, StepDot } from '@/components/ui';
import type { StepState } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** What a row shows at its end: a quiet value, a red "now" tag, a value in alarm red, or any node. */
export type TimelineTrailing =
  | { kind: 'text'; text: string; alert?: boolean }
  | { kind: 'tag'; text: string }
  | { kind: 'node'; node: ReactNode; label?: string };

export type TimelineRow = {
  key: string;
  state: StepState;
  title: string;
  trailing?: TimelineTrailing;
  /** Makes the row a link with a chevron. */
  onPress?: () => void;
};

type TimelineProps = {
  rows: TimelineRow[];
  accessibilityLabel?: string;
};

const trailingLabel = (trailing: TimelineTrailing | undefined): string | undefined =>
  trailing === undefined ? undefined : trailing.kind === 'node' ? trailing.label : trailing.text;

/** Vertical step list of the Mix boards: a status dot per row joined by a line that is red while done. */
export function Timeline({ rows, accessibilityLabel }: TimelineProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Card style={styles.card}>
      <View accessibilityLabel={accessibilityLabel}>
        {rows.map((row, index) => {
          const last = index === rows.length - 1;
          const quiet = row.state !== 'now';
          const label = [row.title, trailingLabel(row.trailing)].filter(Boolean).join(', ');
          const content = (
            <>
              <StepDot state={row.state} />
              <Text variant="mixDlSmall" color={quiet ? 'mu' : 'ink'} numberOfLines={1} style={styles.title}>
                {row.title}
              </Text>
              {row.trailing?.kind === 'text' ? (
                <Text variant="mixSectionLabel" color={row.trailing.alert ? 'redI' : 'mu'}>
                  {row.trailing.text}
                </Text>
              ) : null}
              {row.trailing?.kind === 'tag' ? (
                <View style={styles.tag}>
                  <Text variant="mixPill" color="rI">
                    {row.trailing.text.toLocaleUpperCase()}
                  </Text>
                </View>
              ) : null}
              {row.trailing?.kind === 'node' ? row.trailing.node : null}
              {row.onPress ? (
                <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
              ) : null}
            </>
          );
          return (
            <View key={row.key} style={styles.row}>
              {row.onPress ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={row.onPress}
                  style={({ pressed }) => [styles.line, pressed && styles.pressed]}
                >
                  {content}
                </Pressable>
              ) : (
                <View style={styles.line}>{content}</View>
              )}
              {last ? null : (
                <View
                  pointerEvents="none"
                  style={[styles.joint, row.state === 'done' || row.state === 'part' ? styles.jointDone : null]}
                />
              )}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.xl,
      paddingHorizontal: theme.spacing.cardInset,
    },
    row: {
      height: theme.sizes.mealTouch,
    },
    line: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    tag: {
      paddingVertical: theme.spacing.xxs,
      paddingHorizontal: theme.spacing.tight,
      borderRadius: theme.radii.sm,
      backgroundColor: theme.colors.rT,
    },
    // Sits in the gap between this row's dot and the next one.
    joint: {
      position: 'absolute',
      left: (theme.sizes.mixStatusDot - theme.sizes.stepLine) / 2,
      top: (theme.sizes.mealTouch + theme.sizes.mixStatusDot) / 2 + theme.sizes.border,
      width: theme.sizes.stepLine,
      height: theme.sizes.mealTouch - theme.sizes.mixStatusDot - 2 * theme.sizes.border,
      backgroundColor: theme.colors.line,
    },
    jointDone: {
      backgroundColor: theme.colors.done,
    },
  });
