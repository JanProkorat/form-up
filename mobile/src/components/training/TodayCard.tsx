import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { trainingScale, useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { AreaDisc } from './AreaDisc';
import { HeroCard } from './HeroCard';
import { Num } from './Num';
import { exerciseCount, sessionKind } from './model';
import type { PlannedSession } from './model';

type TodayCardProps = {
  session: PlannedSession;
  onPress: () => void;
};

/** Today's session on the Training tab: kind, name, minutes and exercises, and a play button (board `Training`). */
export function TodayCard({ session, onPress }: TodayCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const styles = makeStyles(theme);
  const kind = t(`training.kind.${sessionKind(session)}`);

  return (
    <HeroCard onPress={onPress} accessibilityLabel={`${t('training.today.label', { kind })}, ${session.name}`}>
      <View style={styles.head}>
        <AreaDisc />
        <Text variant="mixSectionLabel" color="mu">
          {t('training.today.label', { kind })}
        </Text>
      </View>
      <View style={styles.body}>
        <View style={styles.text}>
          <Num title size="heroTitle" numberOfLines={2}>
            {session.name}
          </Num>
          <View style={styles.figures}>
            {session.durationMinutes ? (
              <>
                <Num size="heroNumber">{String(session.durationMinutes)}</Num>
                <Text variant="mixSectionLabel" color="mu">
                  {t('training.units.min')}
                </Text>
              </>
            ) : null}
            <Num size="heroNumber" style={session.durationMinutes ? styles.gap : undefined}>
              {String(exerciseCount(session))}
            </Num>
            <Text variant="mixSectionLabel" color="mu">
              {t('training.units.exercises', { count: exerciseCount(session) })}
            </Text>
          </View>
        </View>
        <View style={styles.play}>
          <SymbolView
            name={session.done ? 'checkmark' : 'play.fill'}
            weight="bold"
            tintColor={theme.colors.onAct}
            size={theme.sizes.mixStepperGlyph - 4}
          />
        </View>
      </View>
    </HeroCard>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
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
      gap: theme.spacing.snug,
    },
    gap: {
      marginLeft: theme.spacing.sm,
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
