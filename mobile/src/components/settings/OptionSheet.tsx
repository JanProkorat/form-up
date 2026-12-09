import { Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Card, Sheet } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type SheetOption<Value extends string> = { value: Value; label: string };

type OptionSheetProps<Value extends string> = {
  visible: boolean;
  title: string;
  options: SheetOption<Value>[];
  selected: Value;
  onSelect: (value: Value) => void;
  onClose: () => void;
};

/** Bottom sheet that lists the choices for one setting and marks the current one. */
export function OptionSheet<Value extends string>({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: OptionSheetProps<Value>) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Card>
        {options.map((option, index) => {
          const isSelected = option.value === selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [styles.option, index > 0 && styles.divider, pressed && styles.pressed]}
            >
              <Text variant="mixRowTitle" style={styles.label}>
                {option.label}
              </Text>
              {isSelected ? (
                <SymbolView
                  name="checkmark"
                  weight="semibold"
                  tintColor={theme.colors.ink}
                  size={theme.sizes.mixChevron}
                />
              ) : null}
            </Pressable>
          );
        })}
      </Card>
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    label: {
      flex: 1,
    },
  });
