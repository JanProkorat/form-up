import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Text } from '@/components/Text';
import { AreaDisc } from '@/components/training/AreaDisc';
import { HeroCard } from '@/components/training/HeroCard';
import { Num } from '@/components/training/Num';
import { trainingScale, useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type CardFigure = { value: string; unit: string };

type SessionCardProps = {
  /** Small caps line beside the disc, such as "1 of 2 today · now". */
  label: string;
  title: string;
  figures: readonly CardFigure[];
  /** Round button on the right: play for the session to do now, a tick once it is done. */
  button: 'play' | 'done' | 'none';
  /** Fixed width inside a horizontal list; full width without it. */
  width?: number;
  accessibilityLabel: string;
  onPress: () => void;
};

/** One of today's training sessions: label, name, minutes and exercises, and the play button (board `Main`). */
export function SessionCard({ label, title, figures, button, width, accessibilityLabel, onPress }: SessionCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <HeroCard
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      style={width === undefined ? styles.card : [styles.card, { width }]}
    >
      <View style={styles.head}>
        <AreaDisc />
        <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.label}>
          {label}
        </Text>
      </View>
      <View style={styles.body}>
        <View style={styles.text}>
          <Num title size="doneTitle" numberOfLines={2}>
            {title}
          </Num>
          <View style={styles.figures}>
            {figures.map((figure, index) => (
              <View key={figure.unit} style={[styles.figure, index > 0 && styles.figureGap]}>
                <Num size="tileNumber">{figure.value}</Num>
                <Text variant="mixSectionLabel" color="mu">
                  {figure.unit}
                </Text>
              </View>
            ))}
          </View>
        </View>
        {button === 'none' ? null : (
          <View style={styles.play}>
            <SymbolView
              name={button === 'done' ? 'checkmark' : 'play.fill'}
              weight="bold"
              tintColor={theme.colors.onAct}
              size={theme.sizes.mixStepperGlyph - 4}
            />
          </View>
        )}
      </View>
    </HeroCard>
  );
}

type RestCardProps = {
  title: string;
  body: string;
  label?: string;
  onPress?: () => void;
};

/** Today has no session: the rest-day card, with the plan notice beside the disc when there is one. */
export function RestCard({ title, body, label, onPress }: RestCardProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <HeroCard onPress={onPress} accessibilityLabel={title} style={styles.card}>
      {label ? (
        <View style={styles.head}>
          <AreaDisc />
          <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.label}>
            {label}
          </Text>
        </View>
      ) : null}
      <Num title size="doneTitle">
        {title}
      </Num>
      <Text variant="mixBody" color="mu">
        {body}
      </Text>
    </HeroCard>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.md,
      padding: theme.spacing.xl,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    label: {
      flex: 1,
      minWidth: 0,
    },
    body: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.md,
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.snug,
    },
    figures: {
      flexDirection: 'row',
      alignItems: 'baseline',
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: theme.spacing.snug,
    },
    figureGap: {
      marginLeft: theme.spacing.md,
    },
    play: {
      width: trainingScale.playButton,
      height: trainingScale.playButton,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.act,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
