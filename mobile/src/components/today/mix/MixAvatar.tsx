import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { initials } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { CoachRole } from '../collaborationRoles';

type MixAvatarProps = {
  /** Full name; its initials are drawn. Omit to draw the role glyph instead. */
  name?: string;
  role?: CoachRole;
  /** Soft tint (inside list rows) or the solid role colour (hero cards). */
  tone?: 'solid' | 'soft';
  size?: number;
};

/** Round coach badge: initials, or the dumbbell / bowl glyph; orange for a trainer, green for a nutritionist. */
export function MixAvatar({ name, role, tone = 'solid', size }: MixAvatarProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const diameter = size ?? theme.sizes.progressAvatar;
  const { colors } = theme;
  const palette =
    role === 'Nutritionist'
      ? { solid: colors.nutrition, soft: colors.gT, ink: colors.gI }
      : role === 'Trainer'
        ? { solid: colors.training, soft: colors.oT, ink: colors.oI }
        : { solid: colors.soft, soft: colors.rT, ink: colors.rI };
  const solid = tone === 'solid';
  const label = initials(name);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: diameter, height: diameter, backgroundColor: solid ? palette.solid : palette.soft },
      ]}
    >
      {label ? (
        <Text variant="mixButton" style={{ color: solid ? colors.ink : palette.ink }}>
          {label}
        </Text>
      ) : (
        <SymbolView
          name={role === 'Nutritionist' ? 'leaf' : 'dumbbell'}
          weight="medium"
          tintColor={solid ? colors.ink : palette.ink}
          size={theme.sizes.mixIconTileGlyph}
        />
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    circle: {
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
