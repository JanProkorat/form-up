import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import type { Collaboration } from '@/api/collaborations';
import { ListCard } from '@/components/profile/ListCard';
import { Text } from '@/components/Text';
import { useShareHistory } from '@/hooks/useShareHistory';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ShareHistorySheetProps = {
  visible: boolean;
  /** The client's active coaches, one switch each. */
  collaborations: readonly Collaboration[];
  onClose: () => void;
};

/** Bottom sheet where the client picks which coaches see their data from before the link. */
export function ShareHistorySheet({ visible, collaborations, onClose }: ShareHistorySheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);
  const sharing = useShareHistory();

  const close = () => {
    sharing.reset();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings.sheet.close')}
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel={t('settings.privacy.sheetTitle')}
          style={styles.sheet}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header" style={styles.title}>
              {t('settings.privacy.sheetTitle')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('settings.sheet.close')}
              onPress={close}
              hitSlop={theme.spacing.xs}
              style={styles.close}
            >
              <SymbolView
                name="xmark"
                tintColor={theme.colors.ink}
                size={theme.sizes.sheetCloseGlyph}
              />
            </Pressable>
          </View>
          <Text variant="caption" color="muted">
            {t('settings.privacy.explanation')}
          </Text>
          <ListCard>
            {collaborations.map((collaboration) => {
              const name = collaboration.professionalName ?? '';
              const role = collaboration.role === 'Nutritionist' ? 'Nutritionist' : 'Trainer';
              return (
                <View key={collaboration.publicId} style={styles.row}>
                  <View style={styles.rowCopy}>
                    <Text variant="body" numberOfLines={1}>
                      {name}
                    </Text>
                    <Text variant="caption" color="muted" numberOfLines={1}>
                      {t(`settings.privacy.roles.${role}`)}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={t('settings.privacy.switchLabel', { name })}
                    value={collaboration.sharesHistory === true}
                    disabled={sharing.isSaving || !collaboration.publicId}
                    onValueChange={(shareHistory) => {
                      if (!collaboration.publicId) return;
                      sharing.setShareHistory({ publicId: collaboration.publicId, shareHistory });
                    }}
                    trackColor={{ false: theme.colors.fieldBorder, true: theme.colors.nutrition }}
                  />
                </View>
              );
            })}
          </ListCard>
          {sharing.saveFailed ? (
            <Text variant="label" color="error" accessibilityRole="alert">
              {t('settings.privacy.saveError')}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: theme.glass.sheet.backdrop[theme.scheme],
    },
    sheet: {
      gap: theme.spacing.lg,
      paddingTop: theme.spacing.xs,
      paddingHorizontal: theme.spacing.xxl,
      paddingBottom: Math.max(insets.bottom, theme.spacing.xl),
      borderTopLeftRadius: theme.glass.sheet.radius,
      borderTopRightRadius: theme.glass.sheet.radius,
      backgroundColor: theme.colors.surface,
    },
    handle: {
      alignSelf: 'center',
      width: theme.glass.sheet.handleWidth,
      height: theme.glass.sheet.handleHeight,
      borderRadius: theme.radii.xs,
      backgroundColor: theme.colors.lineStrong,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    title: {
      flex: 1,
    },
    close: {
      width: theme.sizes.sheetClose,
      height: theme.sizes.sheetClose,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.lineStrong,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.tabItem,
      paddingVertical: theme.spacing.md,
    },
    rowCopy: {
      flex: 1,
    },
  });
