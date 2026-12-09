import { StyleSheet, View } from 'react-native';

import { initials } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { sortedRoles } from './format';

type MessageAvatarProps = {
  name: string | undefined;
  /** The partner's roles: the disc is orange for a trainer and green for a nutritionist only. */
  roles: string[] | undefined;
  size: number;
  /** Faded look for a coach the client no longer works with. */
  muted?: boolean;
};

/** Round initials disc for a conversation partner, tinted by the coach's role. */
export function MessageAvatar({ name, roles, size, muted = false }: MessageAvatarProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const training = sortedRoles(roles).includes('Trainer');
  const tint = muted
    ? { background: theme.colors.soft, ink: theme.colors.mu }
    : training
      ? { background: theme.colors.oT, ink: theme.colors.oI }
      : { background: theme.colors.gT, ink: theme.colors.gI };

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { width: size, height: size, backgroundColor: tint.background }]}
    >
      <Text variant={size > theme.sizes.chatAvatar ? 'mixBodyStrong' : 'mixSubStrong'} style={{ color: tint.ink }}>
        {initials(name)}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    avatar: {
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
