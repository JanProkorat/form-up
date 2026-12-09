import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CoachSearchFieldProps = {
  onOpen: () => void;
  /** A name search or filter is narrowing the list: the button shows a dot. */
  active: boolean;
};

/** Round ink search button in the bottom-right corner; it opens the search and filter sheet. */
export function CoachSearchField({ onOpen, active }: CoachSearchFieldProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom: insets.bottom + theme.spacing.xl }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('coachSearch.searchButton')}
        onPress={onOpen}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <SymbolView name="magnifyingglass" weight="medium" tintColor={theme.colors.onAct} size={theme.sizes.searchFabGlyph} />
        {active ? <View style={styles.dot} /> : null}
      </Pressable>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    layer: {
      position: 'absolute',
      right: theme.spacing.xxl,
    },
    button: {
      width: theme.sizes.searchFab,
      height: theme.sizes.searchFab,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.act,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    dot: {
      position: 'absolute',
      top: theme.spacing.sm,
      right: theme.spacing.sm,
      width: theme.sizes.unreadDot,
      height: theme.sizes.unreadDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.red,
    },
  });
