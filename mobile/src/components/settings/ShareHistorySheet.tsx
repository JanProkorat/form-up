import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Collaboration } from '@/api/collaborations';
import { firstName } from '@/api/collaborations';
import { CoachInitials } from '@/components/CoachInitials';
import { Text } from '@/components/Text';
import { Sheet } from '@/components/ui';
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
  const styles = makeStyles(theme);
  const sharing = useShareHistory();

  const close = () => {
    sharing.reset();
    onClose();
  };

  return (
    <Sheet visible={visible} title={t('settings.privacy.sheetTitle')} onClose={close}>
      <Text variant="mixBody" color="mu">
        {t('settings.privacy.explanation')}
      </Text>
      <View style={styles.list}>
        {collaborations.map((collaboration) => {
          const name = collaboration.professionalName ?? '';
          const role = collaboration.role === 'Nutritionist' ? 'Nutritionist' : 'Trainer';
          return (
            <View key={collaboration.publicId} style={styles.row}>
              <CoachInitials name={name} role={role} />
              <View style={styles.rowCopy}>
                <Text variant="mixRowTitle" numberOfLines={1}>
                  {firstName(name)}
                </Text>
                <Text variant="mixSub" color="mu" numberOfLines={1}>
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
                trackColor={{ false: theme.colors.soft, true: theme.colors.act }}
              />
            </View>
          );
        })}
      </View>
      {sharing.saveFailed ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {t('settings.privacy.saveError')}
        </Text>
      ) : null}
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      gap: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
    },
    rowCopy: {
      flex: 1,
      minWidth: 0,
    },
  });
