import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type RecipesStateProps = {
  kind: 'pending' | 'message' | 'offline';
  title?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Loading, empty, error or not-saved-offline block shown in place of the recipe list. */
export function RecipesState({ kind, title, body, actionLabel, onAction }: RecipesStateProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  if (kind === 'pending') {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={theme.colors.ink} />
      </View>
    );
  }
  const offline = kind === 'offline';
  return (
    <View style={styles.state}>
      {offline ? (
        <View style={styles.iconCircle}>
          <SymbolView name="icloud.slash" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.offlineGlyph} />
        </View>
      ) : null}
      <Text variant="mixH2" accessibilityRole="header" style={styles.centered}>
        {offline ? t('offline.notSaved.title') : title}
      </Text>
      <Text variant="mixBody" color="mu" style={styles.centered}>
        {offline ? t('offline.notSaved.body') : body}
      </Text>
      {!offline && actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    state: {
      gap: theme.spacing.xl,
      paddingVertical: theme.spacing.huge,
    },
    centered: {
      textAlign: 'center',
    },
    action: {
      alignSelf: 'center',
    },
    iconCircle: {
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      width: theme.sizes.offlineIcon,
      height: theme.sizes.offlineIcon,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
    },
  });
