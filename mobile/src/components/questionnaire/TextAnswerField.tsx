import { StyleSheet, TextInput } from 'react-native';

import { SHORT_TEXT_MAX_LENGTH } from '@/components/questionnaire/fillModel';
import type { FieldProps } from '@/components/questionnaire/fieldProps';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** short_text: a roomy multi-line soft field. */
export function TextAnswerField({ question, draft, onChange }: FieldProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <TextInput
      accessibilityLabel={question.label}
      value={draft.text}
      onChangeText={(text) => onChange({ text })}
      maxLength={SHORT_TEXT_MAX_LENGTH}
      multiline
      textAlignVertical="top"
      placeholderTextColor={theme.colors.mu}
      selectionColor={theme.colors.ink}
      style={styles.box}
    />
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    box: {
      ...theme.typography.mixInput,
      minHeight: theme.sizes.mixInput * 3,
      paddingTop: theme.spacing.lg,
      paddingBottom: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixInput,
      backgroundColor: theme.colors.soft,
      color: theme.colors.ink,
    },
  });
