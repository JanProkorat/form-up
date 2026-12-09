import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { CoachRole } from '../collaborationRoles';

type AddRoleRowProps = {
  role: CoachRole;
  onPress: () => void;
};

/** Dashed "add a trainer / nutritionist" slot under a coach (board `.add`). */
export function AddRoleRow({ role, onPress }: AddRoleRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const title = t(`today.findCoach.${role === 'Trainer' ? 'trainer' : 'nutritionist'}.title`);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`today.row.add.${role}`)}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.plus}>
        <SymbolView
          name="plus"
          weight="medium"
          tintColor={role === 'Trainer' ? theme.colors.oI : theme.colors.gI}
          size={theme.sizes.mixStepperGlyph}
        />
      </View>
      <Text variant="mixRowTitle" color="mu">
        {title}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xl,
      padding: theme.spacing.xl,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.borderStrong,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    plus: {
      width: theme.sizes.mixButtonFull,
      height: theme.sizes.mixButtonFull,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
