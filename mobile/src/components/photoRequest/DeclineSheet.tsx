import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { DISMISS_REASON_MAX_LENGTH } from '@/api/photoRequests';
import { Text } from '@/components/Text';
import { Button, Sheet } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DeclineSheetProps = {
  visible: boolean;
  /** How the coach is named in the copy. */
  name: string;
  busy: boolean;
  /** Message about the last failed attempt; the sheet stays open under it. */
  error: string | null;
  onSubmit: (reason: string) => void;
  onClose: () => void;
};

/**
 * Decline sheet: an optional reason, up to 500 characters, then Decline request. It closes with the X, a tap
 * outside it or the Android back button, but not while a decline is being sent.
 */
export function DeclineSheet({ visible, name, busy, error, onSubmit, onClose }: DeclineSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [reason, setReason] = useState('');
  const label = t('photoRequest.decline.reasonLabel', { name });

  return (
    <Sheet
      visible={visible}
      title={t('photoRequest.decline.title', { name })}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <Text variant="mixBody" color="mu">
        {t('photoRequest.decline.body', { name })}
      </Text>
      <View style={styles.field}>
        <Text variant="mixSubStrong" color="mu">
          {label}
        </Text>
        <TextInput
          accessibilityLabel={label}
          multiline
          value={reason}
          onChangeText={setReason}
          maxLength={DISMISS_REASON_MAX_LENGTH}
          placeholderTextColor={theme.colors.mu}
          selectionColor={theme.colors.ink}
          textAlignVertical="top"
          style={[styles.area, error ? styles.areaInvalid : null]}
        />
        <Text variant="mixSub" color="mu" style={styles.counter}>
          {t('photoRequest.decline.counter', { used: reason.length, max: DISMISS_REASON_MAX_LENGTH })}
        </Text>
      </View>
      {error ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button size="full" label={t('photoRequest.decline.submit')} onPress={() => onSubmit(reason)} disabled={busy} />
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    field: {
      gap: theme.spacing.snug,
    },
    area: {
      ...theme.typography.mixInput,
      minHeight: theme.sizes.mixInput * 2,
      paddingVertical: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixInput,
      borderWidth: theme.sizes.border,
      borderColor: 'transparent',
      backgroundColor: theme.colors.soft,
      color: theme.colors.ink,
    },
    areaInvalid: {
      borderColor: theme.colors.redI,
    },
    counter: {
      textAlign: 'right',
    },
  });
