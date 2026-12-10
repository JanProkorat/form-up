import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Allergen, DietaryPreference } from '@/api/generated';
import { Text } from '@/components/Text';
import { allergenColours, dietColours, tagTintAlpha, useTheme, withAlpha } from '@/theme';
import type { Theme } from '@/theme';

type TagPillProps = {
  label: string;
  /** Fixed tag colour from the shared map. */
  colour: string;
  /** When set the tag is a filter toggle: off = outline, on = tinted fill with a colour ring. */
  selected?: boolean;
  onPress?: () => void;
};

function TagPill({ label, colour, selected, onPress }: TagPillProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const isFilter = selected !== undefined;
  const off = isFilter && !selected;

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={isFilter ? { selected } : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.pill,
        off
          ? { borderWidth: theme.sizes.borderStrong, borderColor: theme.colors.line }
          : { backgroundColor: withAlpha(colour, tagTintAlpha) },
        selected ? { borderWidth: theme.sizes.selectionRing, borderColor: colour } : null,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: colour }]} />
      <Text variant="mixTag">{label}</Text>
    </Pressable>
  );
}

export type DietTagProps = {
  value: DietaryPreference;
  selected?: boolean;
  onPress?: () => void;
};

/** Diet pill in the diet's fixed colour; the label reuses the nutritionFood.diets copy. */
export function DietTag({ value, selected, onPress }: DietTagProps) {
  const { t } = useTranslation();
  return <TagPill label={t(`nutritionFood.diets.${value}`)} colour={dietColours[value]} selected={selected} onPress={onPress} />;
}

export type AllergenTagProps = {
  value: Allergen;
  selected?: boolean;
  onPress?: () => void;
};

/** Allergen pill in the allergen's fixed colour; the label reuses the nutritionFood.allergenNames copy. */
export function AllergenTag({ value, selected, onPress }: AllergenTagProps) {
  const { t } = useTranslation();
  return (
    <TagPill label={t(`nutritionFood.allergenNames.${value}`)} colour={allergenColours[value]} selected={selected} onPress={onPress} />
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: theme.spacing.snug,
      height: theme.sizes.mixTag,
      paddingHorizontal: theme.spacing.md,
      borderRadius: theme.radii.mixTag,
    },
    dot: {
      width: theme.sizes.mixTagDot,
      height: theme.sizes.mixTagDot,
      borderRadius: theme.radii.pill,
    },
  });
