import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { StepLabel } from '@/components/onboarding/StepLabel';
import { Chip } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ChipListProps = {
  label: string;
  addLabel: string;
  items: string[];
  onRemove: (index: number) => void;
  /** Opens the sheet where entries are typed. */
  onAdd: () => void;
};

/** An optional list of typed entries: ink chips with a cross, then an outlined "Add" chip. */
export function ChipList({ label, addLabel, items, onRemove, onAdd }: ChipListProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.root}>
      <StepLabel label={label} />
      <View style={styles.chips}>
        {items.map((item, index) => (
          <View
            key={item}
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.removeItem', { item })}
            onAccessibilityTap={() => onRemove(index)}
          >
            <Chip
              label={item}
              selected
              onPress={() => onRemove(index)}
              icon={
                <SymbolView
                  name="xmark"
                  weight="medium"
                  tintColor={theme.colors.onAct}
                  size={theme.sizes.chipRemoveGlyph}
                />
              }
            />
          </View>
        ))}
        <Chip
          label={addLabel}
          onPress={onAdd}
          icon={<SymbolView name="plus" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.stepGlyph} />}
        />
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xs,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
  });
