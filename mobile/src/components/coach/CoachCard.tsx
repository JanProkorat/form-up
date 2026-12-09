import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { coachFullName } from '@/api/professionals';
import type { CoachSummary } from '@/api/professionals';
import { MessageAvatar } from '@/components/messages/MessageAvatar';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CoachCardProps = {
  coach: CoachSummary;
  onPress: () => void;
};

/** One search result: role-tinted initials, name, and a line of specialty, place and availability. */
export function CoachCard({ coach, onPress }: CoachCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const name = coachFullName(coach);
  const meta = [
    coach.specializations?.[0],
    coach.city,
    coach.online ? t('coachSearch.online') : undefined,
    coach.acceptNewClients ? t('coachSearch.open') : t('coachSearch.waitlist'),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${meta}`}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.row}>
          <MessageAvatar name={name} roles={coach.roles} size={theme.sizes.coachCardAvatar} />
          <View style={styles.copy}>
            <Text variant="mixRowTitle" numberOfLines={1}>
              {name}
            </Text>
            <Text variant="mixSectionLabel" color="mu" numberOfLines={2}>
              {meta}
            </Text>
          </View>
          <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
        </View>
      </Card>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    card: {
      paddingVertical: theme.spacing.xl,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
  });
