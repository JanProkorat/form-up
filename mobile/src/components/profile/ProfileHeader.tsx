import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';

import { coachInitials } from '@/api/professionals';
import { ImageViewer } from '@/components/photos/ImageViewer';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ProfileHeaderProps = {
  firstName?: string;
  lastName?: string;
  avatarBlobUrl?: string;
  name: string;
};

/** Neutral avatar and the name at the top of the Profile card (board `.av.l` + `.dl`). */
export function ProfileHeader({ firstName, lastName, avatarBlobUrl, name }: ProfileHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [viewerOpen, setViewerOpen] = useState(false);

  const avatar = (
    <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {avatarBlobUrl ? (
        <Image source={{ uri: avatarBlobUrl }} style={styles.image} contentFit="cover" />
      ) : (
        <Text variant="mixNumSmall" style={styles.initials}>
          {coachInitials({ firstName, lastName })}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      {avatarBlobUrl ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.viewPhoto')}
            onPress={() => setViewerOpen(true)}
          >
            {avatar}
          </Pressable>
          <ImageViewer
            uri={viewerOpen ? avatarBlobUrl : null}
            imageLabel={t('profile.photoLabel')}
            closeLabel={t('photos.viewer.close')}
            onClose={() => setViewerOpen(false)}
          />
        </>
      ) : (
        avatar
      )}
      {name ? (
        <Text variant="mixDl" accessibilityRole="header" numberOfLines={1} style={styles.name}>
          {firstName || name}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    avatar: {
      width: theme.sizes.profileAvatar - theme.spacing.xxs,
      height: theme.sizes.profileAvatar - theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
    },
    image: {
      width: '100%',
      height: '100%',
    },
    initials: {
      color: theme.colors.ink,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
  });
