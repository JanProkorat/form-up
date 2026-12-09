import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';

import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { OptionCard } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type ChoiceOption<T extends string | number> = {
  value: T;
  title: string;
  hint?: string;
};

type ChoiceSheetProps<T extends string | number> = {
  visible: boolean;
  title: string;
  options: readonly ChoiceOption<T>[];
  value: T | null;
  /** Called with the picked value; the sheet closes itself afterwards. */
  onSelect: (value: T) => void;
  onClose: () => void;
};

/** Pick-one sheet (board EditGoalSheet): picking an option applies it and closes. */
export function ChoiceSheet<T extends string | number>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: ChoiceSheetProps<T>) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { height } = useWindowDimensions();

  return (
    <SheetFrame
      visible={visible}
      title={title}
      dismissOnBackdrop
      onClose={onClose}
      action={<SheetCancel onPress={onClose} />}
    >
      <ScrollView
        accessibilityRole="radiogroup"
        style={{ maxHeight: height * 0.6 }}
        contentContainerStyle={styles.options}
      >
        {options.map((option) => (
          <OptionCard
            key={String(option.value)}
            title={option.title}
            subtitle={option.hint}
            selected={option.value === value}
            onPress={() => {
              onSelect(option.value);
              onClose();
            }}
          />
        ))}
      </ScrollView>
    </SheetFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    options: {
      gap: theme.spacing.xs,
    },
  });
