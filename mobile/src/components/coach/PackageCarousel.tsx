import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PublicProfilePackageDto } from '@/api/generated';
import { SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { PackageCard } from './PackageCard';

type PackageCarouselProps = {
  packages: readonly PublicProfilePackageDto[];
  /** False while payments are hidden: prices and period units are left out. */
  showPrices: boolean;
};

/** The coach's packages as cards you swipe through, with the count in the label and page dots below. */
export function PackageCarousel({ packages, showPrices }: PackageCarouselProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { width: screenWidth } = useWindowDimensions();
  const [page, setPage] = useState(0);

  if (packages.length === 0) return null;

  const cardWidth = packages.length === 1 ? screenWidth - theme.spacing.xxl * 2 : screenWidth - theme.spacing.xxl * 2 - theme.spacing.huge;
  const interval = cardWidth + theme.spacing.md;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / interval);
    setPage(Math.min(Math.max(next, 0), packages.length - 1));
  };

  return (
    <View style={styles.section}>
      <SectionLabel>{`${t('coachProfile.packages')} · ${packages.length}`}</SectionLabel>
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
        accessibilityLabel={t('coachProfile.packages')}
      >
        {packages.map((pack, index) => (
          <PackageCard
            key={`${pack.name ?? ''}-${index}`}
            pack={pack}
            width={cardWidth}
            showPrices={showPrices}
          />
        ))}
      </ScrollView>
      {packages.length > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {packages.map((pack, index) => (
            <View key={`${pack.name ?? ''}-${index}`} style={[styles.dot, index === page && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    section: {
      gap: theme.spacing.xs,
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
      backgroundColor: theme.colors.act,
    },
    scroller: {
      marginHorizontal: -theme.spacing.xxl,
    },
    cards: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
      paddingTop: theme.spacing.xxs,
      paddingBottom: theme.spacing.xs,
    },
  });
