import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type InfoRowProps = {
  label: string;
  /** Current answer; a row with none shows "Not set". */
  value: string | null;
  /** Element shown instead of the text value, such as tags. */
  valueNode?: ReactNode;
  /** What is wrong with the answer, shown under the row. */
  error?: string;
  /** Without a handler the row shows a lock instead of a chevron. */
  onPress?: () => void;
};

/** One My info answer (board `.tli.lk`): title, muted value and a chevron. */
export function InfoRow({ label, value, valueNode, error, onPress }: InfoRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const shown = value && value.length > 0 ? value : t('onboarding.notSet');

  const content = (
    <>
      <Text variant="mixRowTitle" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      <View style={styles.value}>
        {valueNode ?? (
          <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.valueText}>
            {shown}
          </Text>
        )}
      </View>
      <SymbolView
        name={onPress ? 'chevron.right' : 'lock'}
        weight="medium"
        tintColor={theme.colors.mu}
        size={onPress ? theme.sizes.mixChevron : theme.sizes.measureInfoGlyph}
      />
    </>
  );

  return (
    <View style={styles.root}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('editProfile.info.rowLabel', { label, value: shown })}
          onPress={onPress}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`${label}: ${shown}`} style={styles.row}>
          {content}
        </View>
      )}
      {error ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xxs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
      paddingVertical: theme.spacing.xs,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    label: {
      flexShrink: 0,
      maxWidth: '60%',
    },
    value: {
      flex: 1,
      minWidth: 0,
      alignItems: 'flex-end',
    },
    valueText: {
      textAlign: 'right',
      textTransform: 'uppercase',
    },
    error: {
      textAlign: 'right',
      paddingBottom: theme.spacing.xs,
    },
  });
