import type { ReactNode, Ref } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { TextInputInstance, TextInputProps } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type AuthFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  /** Error text under the field, in destructive red text. */
  error?: string;
  /** Outlines the field in red without text, when the message is shown elsewhere. */
  invalid?: boolean;
  /** Control inside the field on the right, such as a show/hide link. */
  trailing?: ReactNode;
  inputRef?: Ref<TextInputInstance>;
};

/** Labelled soft-filled text field of the start flow: the `ui/FormField` look plus a trailing slot and a focus ref. */
export function AuthField({ label, error, invalid = false, trailing, inputRef, ...input }: AuthFieldProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.wrap}>
      <Text variant="mixSubStrong" color="mu">
        {label}
      </Text>
      <View style={[styles.field, (invalid || error) && styles.invalid]}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          placeholderTextColor={theme.colors.mu}
          {...input}
          style={[styles.input, theme.typography.mixInput, { color: theme.colors.ink }]}
        />
        {trailing}
      </View>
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
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      height: theme.sizes.mixInput,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixInput,
      borderWidth: theme.sizes.borderStrong,
      borderColor: 'transparent',
      backgroundColor: theme.colors.soft,
    },
    invalid: {
      borderColor: theme.colors.redI,
    },
    input: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      padding: 0,
    },
  });
