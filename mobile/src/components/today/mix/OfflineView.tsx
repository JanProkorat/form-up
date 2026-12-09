import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type OfflineViewProps = {
  onRetry: () => void;
};

/** Today with nothing saved on the phone and no connection (board `TodayOffline`). */
export function OfflineView({ onRetry }: OfflineViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.wrap}>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SymbolView
          name="wifi.slash"
          weight="medium"
          tintColor={theme.colors.ink}
          size={theme.sizes.offlineGlyph}
        />
      </View>
      <Text variant="mixH1" accessibilityRole="header">
        {t('todayMix.offline.title')}
      </Text>
      <Text variant="mixBody" color="mu" style={styles.body}>
        {t('offline.notSaved.title')}
      </Text>
      <Button
        label={t('todayMix.offline.retry')}
        variant="outlined"
        onPress={onRetry}
        icon={
          <SymbolView
            name="arrow.clockwise"
            weight="medium"
            tintColor={theme.colors.ink}
            size={theme.sizes.rowGlyph}
          />
        }
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingTop: theme.sizes.heroIcon,
    },
    icon: {
      width: theme.sizes.editAvatar,
      height: theme.sizes.editAvatar,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
      marginBottom: theme.spacing.md,
    },
    body: {
      textAlign: 'center',
      marginBottom: theme.spacing.md,
    },
  });
