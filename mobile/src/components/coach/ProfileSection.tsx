import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import { Card, ListRow, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ProfileSectionProps = {
  label: string;
  /** Small hint under the label. */
  note?: string;
  children: ReactNode;
};

/** A labelled block on a coach profile. */
export function ProfileSection({ label, note, children }: ProfileSectionProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.section}>
      <SectionLabel>{label}</SectionLabel>
      {note ? (
        <Text variant="mixSub" color="mu">
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** The card that holds a profile section's rows. */
export function ProfileCard({ children }: { children: ReactNode }) {
  return <Card>{children}</Card>;
}

type ProfileRowProps = {
  symbol: SFSymbol;
  title: string;
  subtitle?: string;
  /** Row is a link: shows a chevron and responds to taps. */
  onPress?: () => void;
  /** First row in a card has no divider. */
  first?: boolean;
};

/** An icon tile, a title and an optional second line; tappable when `onPress` is given. */
export function ProfileRow({ symbol, title, subtitle, onPress, first = false }: ProfileRowProps) {
  return <ListRow icon={symbol} title={title} subtitle={subtitle} divider={!first} onPress={onPress} />;
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    section: {
      gap: theme.spacing.xxs,
    },
  });
