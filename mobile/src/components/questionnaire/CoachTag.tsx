import { StyleSheet, View } from 'react-native';
import type { TFunction } from 'i18next';

import { initials, parseCoachRoles } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CoachTagProps = {
  /** Full name, for the initials. */
  name: string | undefined;
  /** The uppercase line beside the avatar, such as "Jana · Nutritionist" or a section name. */
  caption: string;
  /** Orange for a trainer, green for a nutritionist: colour marks the area. */
  area: 'training' | 'nutrition';
};

/** Orange when the coach also trains, green otherwise. */
export const coachArea = (coachRole: string | undefined): CoachTagProps['area'] =>
  parseCoachRoles(coachRole).includes('Trainer') ? 'training' : 'nutrition';

/** "Jana · Nutritionist": the name, then the role when it is known. */
export function coachCaption(t: TFunction, name: string, coachRole: string | undefined): string {
  const roles = parseCoachRoles(coachRole)
    .map((role) => t(`invites.roles.${role}`))
    .join(t('invites.roleJoiner'));
  return [name, roles].filter(Boolean).join(' · ');
}

/** Tinted initials avatar with a small uppercase caption (board `.av` + `.dk2`). */
export function CoachTag({ name, caption, area }: CoachTagProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const training = area === 'training';

  return (
    <View accessible accessibilityLabel={caption} style={styles.row}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.avatar, { backgroundColor: training ? theme.colors.oT : theme.colors.gT }]}
      >
        <Text variant="mixBodyStrong" color={training ? 'oI' : 'gI'}>
          {initials(name)}
        </Text>
      </View>
      <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.caption}>
        {caption}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    avatar: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    caption: {
      flexShrink: 1,
    },
  });
