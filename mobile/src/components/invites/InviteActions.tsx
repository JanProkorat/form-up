import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type InviteActionsProps = {
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  /** Overrides the accept label; defaults to the invite copy. */
  acceptLabel?: string;
  /** Overrides the decline label; defaults to the invite copy. */
  declineLabel?: string;
};

/** Decline (soft) and Accept (ink) for the invite and the package proposal. */
export function InviteActions({ busy, onAccept, onDecline, acceptLabel, declineLabel }: InviteActionsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      <Button
        label={declineLabel ?? t('invites.decline')}
        variant="soft"
        size="full"
        disabled={busy}
        onPress={onDecline}
        style={styles.decline}
      />
      <Button
        label={acceptLabel ?? t('invites.acceptInvite')}
        size="full"
        disabled={busy}
        onPress={onAccept}
        style={styles.accept}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: theme.spacing.md,
    },
    accept: {
      flex: 2,
    },
    decline: {
      flex: 1,
    },
  });
