import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';

import type { ClientPlanSummaryPhoto } from '@/api/generated';
import { Text } from '@/components/Text';
import { SectionLabel } from '@/components/ui';
import { dayLabel, parseTime } from '@/components/journey/format';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type BeforeAfterProps = {
  first: ClientPlanSummaryPhoto;
  last: ClientPlanSummaryPhoto;
};

function PhotoTile({ photo, caption }: { photo: ClientPlanSummaryPhoto; caption: string }) {
  const { i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const takenAt = parseTime(photo.takenAt);
  const date = takenAt !== null ? dayLabel(i18n.language, takenAt) : caption;
  return (
    <View style={styles.tile}>
      <Image
        source={photo.displayUrl ? { uri: photo.displayUrl } : undefined}
        contentFit="cover"
        style={styles.photo}
        accessibilityIgnoresInvertColors
        accessibilityLabel={caption}
      />
      <Text variant="mixSectionLabel" style={styles.date}>
        {date}
      </Text>
    </View>
  );
}

/** The first and last progress photo of the plan window side by side; a lone photo is shown once. */
export function BeforeAfter({ first, last }: BeforeAfterProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const single = first.id !== undefined && first.id === last.id;

  return (
    <View style={styles.root}>
      <SectionLabel>{t('journey.summary.beforeAfter')}</SectionLabel>
      <View style={styles.pair}>
        {single ? (
          <PhotoTile photo={first} caption={t('journey.summary.onlyPhoto')} />
        ) : (
          <>
            <PhotoTile photo={first} caption={t('journey.summary.start')} />
            <PhotoTile photo={last} caption={t('journey.summary.end')} />
          </>
        )}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xs,
    },
    pair: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
    },
    tile: {
      flex: 1,
      minWidth: 0,
      height: theme.sizes.noteRowThumbHeight * 2,
      borderRadius: theme.radii.mixCard,
      overflow: 'hidden',
      backgroundColor: theme.colors.soft,
    },
    photo: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    date: {
      position: 'absolute',
      left: theme.spacing.md,
      bottom: theme.spacing.sm,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.hair,
      borderRadius: theme.radii.pill,
      overflow: 'hidden',
      textTransform: 'uppercase',
      backgroundColor: theme.colors.act,
      color: theme.colors.onAct,
    },
  });
