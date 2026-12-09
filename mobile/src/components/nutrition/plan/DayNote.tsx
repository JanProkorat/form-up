import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DayNoteProps = { label: string; note: string };

/** The coach's note for a day or a recipe: soft card with a speech-bubble glyph, label and text (board `.nt`). */
export function DayNote({ label, note }: DayNoteProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.card}>
      <SymbolView name="bubble.left" weight="medium" tintColor={theme.colors.gI} size={theme.sizes.mixIconTileGlyph} />
      <View style={styles.copy}>
        <Text variant="mixSectionLabel" color="mu">
          {label}
        </Text>
        <Text variant="mixBody">{note}</Text>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: theme.spacing.lg,
      padding: theme.spacing.roomy,
      borderRadius: theme.radii.mixCard,
      backgroundColor: theme.colors.soft,
    },
    copy: {
      flex: 1,
      gap: theme.spacing.hair,
    },
  });
