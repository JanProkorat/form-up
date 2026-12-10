import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { CoachRole } from '../collaborationRoles';

import { Display } from './Display';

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
      <Display title size="rowTitle" color="mu" numberOfLines={2} style={styles.title}>
        {title}
      </Display>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xl,
      minHeight: theme.sizes.slotMin,
      paddingVertical: theme.spacing.md,
      paddingLeft: theme.spacing.xl,
      paddingRight: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.selectionRing,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    plus: {
      width: theme.sizes.areaDisc,
      height: theme.sizes.areaDisc,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.selectionRing,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
