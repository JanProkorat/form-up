import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { exerciseCount } from '@/components/training/model';
import type { PlannedSession } from '@/components/training/model';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { noticeFigure, noticeLabel, nowSessionIndex } from './runningModel';
import type { PlanNotice } from './runningModel';
import { RestCard, SessionCard } from './SessionCard';
import type { CardFigure } from './SessionCard';

type SessionCarouselProps = {
  sessions: readonly PlannedSession[];
  planId: string;
  /** Last-week or plan-ends line; it takes over the label and second figure of the session to do now. */
  notice?: PlanNotice | undefined;
};

/** Today's training sessions: one card each, swiped sideways with page dots; a rest card when there are none. */
export function SessionCarousel({ sessions, planId, notice }: SessionCarouselProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { width: screenWidth } = useWindowDimensions();
  const [page, setPage] = useState(0);

  const noticeText = notice ? noticeLabel(t, i18n.language, notice) : undefined;
  const noticeFig = notice ? noticeFigure(t, notice) : undefined;

  if (sessions.length === 0) {
    return (
      <RestCard
        title={t('training.today.restTitle')}
        body={t('training.today.restBody')}
        label={noticeText}
        onPress={() => router.push({ pathname: '/training/plan/[planId]', params: { planId } })}
      />
    );
  }

  const now = nowSessionIndex(sessions);
  const noticeIndex = now === -1 ? 0 : now;
  const total = sessions.length;
  const multiple = total > 1;
  const cardWidth = screenWidth - theme.spacing.xxl * 2 - theme.spacing.huge;
  const interval = cardWidth + theme.spacing.md;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / interval);
    setPage(Math.min(Math.max(next, 0), total - 1));
  };

  const cards = sessions.map((session, index) => {
    const isNow = index === now;
    const noticed = noticeText !== undefined && index === noticeIndex;
    const sessionLabel = multiple
      ? t('todayMix.running.sessionOf', { index: index + 1, total })
      : t('todayMix.running.today');
    const label = noticed
      ? noticeText
      : session.done
        ? `${sessionLabel} · ${t('common.stepDone')}`
        : multiple && isNow
          ? `${sessionLabel} · ${t('todayMix.now')}`
          : sessionLabel;
    const exercises = exerciseCount(session);
    const figures: CardFigure[] = [];
    if (session.durationMinutes) figures.push({ value: String(session.durationMinutes), unit: t('training.units.min') });
    if (noticed && noticeFig) figures.push(noticeFig);
    else figures.push({ value: String(exercises), unit: t('training.units.exercises', { count: exercises }) });

    return (
      <SessionCard
        key={session.id}
        label={label}
        title={session.name}
        figures={figures}
        button={session.done ? 'done' : isNow ? 'play' : 'none'}
        mode={multiple ? 'carousel' : 'single'}
        width={multiple ? cardWidth : undefined}
        accessibilityLabel={`${label}, ${session.name}`}
        onPress={() => router.push({ pathname: '/training/session/[sessionId]', params: { sessionId: session.id, planId } })}
      />
    );
  });

  if (!multiple) return <>{cards}</>;

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={interval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEventThrottle={16}
        onScroll={onScroll}
        style={styles.scroller}
        contentContainerStyle={styles.cards}
        accessibilityLabel={t('todayMix.running.sessionsLabel')}
      >
        {cards}
      </ScrollView>
      <View
        style={styles.dots}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {sessions.map((session, index) => (
          <View key={session.id} style={[styles.dot, index === page && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      gap: theme.spacing.xs,
    },
    scroller: {
      marginHorizontal: -theme.spacing.xxl,
    },
    cards: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
    },
    dots: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.snug,
    },
    dot: {
      width: theme.sizes.pageDot,
      height: theme.sizes.pageDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
    },
    dotActive: {
      width: theme.sizes.pageDotActive,
      backgroundColor: theme.colors.done,
    },
  });
