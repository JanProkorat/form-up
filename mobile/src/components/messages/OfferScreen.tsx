import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { Card, RoundButton } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { sortedRoles } from './format';

type OfferScreenProps = {
  /** Glyph in the role disc: an envelope for an invite, a flag for a package proposal. */
  icon: SFSymbol;
  /** Small line next to the disc, such as "Invites you · expires in 5 days". */
  eyebrow: string;
  name: string;
  /** The coach's roles: orange for a trainer, green for a nutritionist only. */
  roles: string[] | undefined;
  avatarUrl: string | undefined;
  backLabel: string;
  onBack: () => void;
  /** Opens the coach's profile from the name row. */
  onOpenProfile?: () => void;
  profileLabel: string;
  /** The coach's own words, in a bubble under the name. */
  message?: string;
  /** Quiet lines under the message. */
  notes?: string[];
  /** The package card. */
  children?: ReactNode;
  /** Small centred note above the action buttons. */
  footnote: string;
  actions: ReactNode;
};

/** Shared layout of the invite and the package proposal: tinted hero, coach, message, package, action bar. */
export function OfferScreen({
  icon,
  eyebrow,
  name,
  roles,
  avatarUrl,
  backLabel,
  onBack,
  onOpenProfile,
  profileLabel,
  message,
  notes = [],
  children,
  footnote,
  actions,
}: OfferScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);
  const training = sortedRoles(roles).includes('Trainer') || sortedRoles(roles).length === 0;
  const tint = training ? theme.colors.oT : theme.colors.gT;
  const area = training ? theme.colors.training : theme.colors.nutrition;
  const areaInk = training ? theme.colors.onTraining : theme.colors.onNutrition;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: tint }]}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.heroImage} contentFit="cover" />
          ) : (
            <SymbolView name="person" weight="medium" tintColor={area} size={theme.sizes.heroIcon} />
          )}
        </View>
        <View style={styles.sheet}>
          <View style={styles.eyebrowRow}>
            <View style={[styles.disc, { backgroundColor: area }]}>
              <SymbolView name={icon} weight="medium" tintColor={areaInk} size={theme.sizes.coachGlyph} />
            </View>
            <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.eyebrow}>
              {eyebrow}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profileLabel}
            disabled={!onOpenProfile}
            onPress={onOpenProfile}
            style={styles.nameRow}
          >
            <Text variant="mixH1" accessibilityRole="header" style={styles.name}>
              {name}
            </Text>
            {onOpenProfile ? (
              <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
            ) : null}
          </Pressable>
          <OfflineBanner />
          {message ? (
            <Card padded>
              <Text variant="mixBody">{message}</Text>
            </Card>
          ) : null}
          {notes.map((note) => (
            <Text key={note} variant="mixSub" color="mu">
              {note}
            </Text>
          ))}
          {children}
        </View>
      </ScrollView>

      <View style={styles.back}>
        <RoundButton icon="chevron.left" label={backLabel} onPress={onBack} />
      </View>
      <View style={styles.bar}>
        <Text variant="mixSub" color="mu" style={styles.footnote}>
          {footnote}
        </Text>
        {actions}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    scroll: {
      paddingBottom:
        theme.sizes.mixButtonFull +
        theme.typography.mixSub.lineHeight * 3 +
        Math.max(insets.bottom, theme.spacing.xl) +
        theme.spacing.huge,
    },
    hero: {
      height: theme.sizes.coachHero,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroImage: StyleSheet.absoluteFill,
    back: {
      position: 'absolute',
      top: insets.top + theme.spacing.safeAreaGap,
      left: insets.left + theme.spacing.xxl,
    },
    sheet: {
      gap: theme.spacing.lg,
      marginTop: -theme.radii.mixSheet,
      padding: theme.spacing.xxl,
      borderTopLeftRadius: theme.radii.mixSheet,
      borderTopRightRadius: theme.radii.mixSheet,
      backgroundColor: theme.colors.bg,
    },
    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    disc: {
      width: theme.sizes.backButton + theme.spacing.xxs,
      height: theme.sizes.backButton + theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    eyebrow: {
      flex: 1,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    name: {
      flex: 1,
    },
    footnote: {
      textAlign: 'center',
    },
    bar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      gap: theme.spacing.md,
      paddingTop: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
      paddingBottom: Math.max(insets.bottom, theme.spacing.xl),
      backgroundColor: theme.colors.bg,
    },
  });
