import { StyleSheet, View } from 'react-native';

import { initials } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CoachInitialsProps = {
  name?: string;
  /** Trainer gets the training tint, Nutritionist the nutrition tint; anything else is neutral. */
  role?: string;
};

/** Round tile with a coach's initials, tinted by the area the coach works in. */
export function CoachInitials({ name, role }: CoachInitialsProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { colors } = theme;
  const tone =
    role === 'Trainer'
      ? { tile: colors.oT, ink: colors.oI }
      : role === 'Nutritionist'
        ? { tile: colors.gT, ink: colors.gI }
        : { tile: colors.soft, ink: colors.mu };

  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, { backgroundColor: tone.tile }]}>
      <Text variant="mixSubStrong" style={{ color: tone.ink }}>
        {initials(name)}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tile: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
