import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import type { FieldProps } from '@/components/questionnaire/fieldProps';
import { Chip } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const PER_ROW = 5;

/** scale: numbered chips from the question's lowest to highest value, five to a row. */
export function ScaleField({ question, draft, onChange }: FieldProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const min = question.min ?? 1;
  const max = question.max ?? 10;
  const values = Array.from({ length: Math.max(max - min + 1, 0) }, (_, index) => min + index);
  const rows = Array.from({ length: Math.ceil(values.length / PER_ROW) }, (_, row) =>
    values.slice(row * PER_ROW, (row + 1) * PER_ROW),
  );

  return (
    <View style={styles.root}>
      <View accessibilityRole="radiogroup" accessibilityLabel={question.label} style={styles.grid}>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((value) => (
              <Chip
                key={value}
                label={String(value)}
                selected={draft.number === value}
                onPress={() => onChange({ number: value })}
                style={styles.cell}
              />
            ))}
            {Array.from({ length: PER_ROW - row.length }, (_, index) => (
              <View key={`gap-${index}`} style={styles.flex} />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.ends}>
        <Text variant="mixSub" color="mu">
          {t('questionnaireFill.scale.low')}
        </Text>
        <Text variant="mixSub" color="mu">
          {t('questionnaireFill.scale.high')}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xs,
    },
    grid: {
      gap: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      gap: theme.spacing.xs,
    },
    cell: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: 0,
    },
    flex: {
      flex: 1,
    },
    ends: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
  });
