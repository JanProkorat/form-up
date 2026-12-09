import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { StepDot } from '@/components/ui';
import type { StepState } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type TimelineKind = 'group' | 'past' | 'current' | 'future' | 'preparing';

type TimelineRowProps = {
  kind: TimelineKind;
  title: string;
  /** Right-hand figure: progress, a start date or "Preparing". */
  detail?: string;
  /** A group row shows a down/up chevron, other rows a right chevron; a row without a handler has none. */
  expanded?: boolean;
  /** Week rows opened out of a group sit one step to the right. */
  nested?: boolean;
  /** Draws the line down to the next row's dot; red when this row is done. */
  connector?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

const DOT_STATE: Record<TimelineKind, StepState> = {
  group: 'done',
  past: 'done',
  current: 'now',
  future: 'todo',
  preparing: 'todo',
};

/** One row of the plan timeline (board `.tli`): status dot, week title, figure, chevron. */
export function TimelineRow({
  kind,
  title,
  detail,
  expanded = false,
  nested = false,
  connector = false,
  onPress,
  accessibilityLabel,
}: TimelineRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const muted = kind !== 'current';
  const chevron = kind === 'group' ? (expanded ? 'chevron.up' : 'chevron.down') : 'chevron.right';
  const indent = nested ? theme.spacing.md : 0;
  const done = kind === 'group' || kind === 'past';

  const content = (
    <>
      {connector ? (
        <View
          style={[
            styles.connector,
            { left: indent + theme.sizes.mixStatusDot / 2 - theme.sizes.stepLine / 2 },
            done && styles.connectorDone,
          ]}
        />
      ) : null}
      <View style={{ marginLeft: indent }}>
        <StepDot state={DOT_STATE[kind]} />
      </View>
      <Text variant="mixRowTitle" color={muted ? 'mu' : 'ink'} numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {kind === 'current' ? (
        <View style={styles.now}>
          <Text variant="mixPill" color="redI" style={styles.nowText}>
            {t('nutritionLibrary.plans.now')}
          </Text>
        </View>
      ) : detail ? (
        <Text variant="mixSectionLabel" color="mu">
          {detail}
        </Text>
      ) : null}
      {onPress ? (
        <SymbolView name={chevron} weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel ?? [title, detail].filter(Boolean).join(', ')} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={kind === 'group' ? { expanded } : undefined}
      accessibilityLabel={accessibilityLabel ?? [title, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      height: theme.sizes.mixRow,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    connector: {
      position: 'absolute',
      top: theme.sizes.mixRow / 2 + theme.sizes.mixStatusDot / 2,
      height: theme.sizes.mixRow - theme.sizes.mixStatusDot,
      width: theme.sizes.stepLine,
      backgroundColor: theme.colors.line,
    },
    connectorDone: {
      backgroundColor: theme.colors.done,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    now: {
      height: theme.sizes.mixChipSmall,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.rT,
    },
    nowText: {
      textTransform: 'uppercase',
    },
  });
