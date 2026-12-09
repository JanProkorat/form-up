import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type DialogProps = {
  visible: boolean;
  title: string;
  /** Body text under the title. */
  message?: string;
  /** Called for the Android back gesture and a tap on the backdrop. */
  onClose: () => void;
  /** Buttons or other content under the message; stack `Button`s here. */
  children?: ReactNode;
};

/** Centred dialog over a dimmed screen. */
export function Dialog({ visible, title, message, onClose, children }: DialogProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.scrim]}
        />
        <View accessibilityViewIsModal accessibilityLabel={title} style={styles.card}>
          <Text variant="mixH2" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {message ? (
            <Text variant="mixBody" color="mu" style={styles.message}>
              {message}
            </Text>
          ) : null}
          {children ? <View style={styles.actions}>{children}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: theme.spacing.xxxl,
    },
    scrim: {
      backgroundColor: theme.colors.scrim,
    },
    card: {
      width: '100%',
      maxWidth: theme.sizes.mixDialogWidth,
      gap: theme.spacing.md,
      padding: theme.spacing.xxl,
      borderRadius: theme.radii.mixDialog,
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    title: {
      textTransform: 'uppercase',
      textAlign: 'center',
    },
    message: {
      textAlign: 'center',
    },
    actions: {
      gap: theme.spacing.xs,
      marginTop: theme.spacing.xs,
    },
  });
