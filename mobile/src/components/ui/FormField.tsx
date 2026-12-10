import { StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type FormFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  /** Label above the field. */
  label: string;
  /** Error text under the field, in destructive red text. */
  error?: string;
};

/** Labelled soft-filled text field (board `.fl` + `.in`). Pass `multiline` for the tall variant. */
export function FormField({ label, error, multiline, ...input }: FormFieldProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.wrap}>
      <Text variant="mixSubStrong" color="mu">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.mu}
        multiline={multiline}
        {...input}
        style={[styles.input, multiline && styles.multiline, theme.typography.mixInput, { color: theme.colors.ink }]}
      />
      {error ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      gap: theme.spacing.snug,
    },
    input: {
      height: theme.sizes.mixInput,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixInput,
      backgroundColor: theme.colors.soft,
    },
    multiline: {
      height: theme.sizes.mixInput * 2,
      paddingTop: theme.spacing.lg,
      textAlignVertical: 'top',
    },
  });
