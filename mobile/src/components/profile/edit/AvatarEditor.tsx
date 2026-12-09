import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { AvatarFailure } from '@/api/avatar';
import { coachInitials } from '@/api/professionals';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type AvatarEditorProps = {
  firstName?: string;
  lastName?: string;
  avatarBlobUrl?: string;
  /** A photo action is running. */
  busy: boolean;
  failure: AvatarFailure | null;
  onChange: () => void;
  onRemove: () => void;
};

/** The profile photo with its camera badge and Remove photo action; they apply immediately. */
export function AvatarEditor({
  firstName,
  lastName,
  avatarBlobUrl,
  busy,
  failure,
  onChange,
  onRemove,
}: AvatarEditorProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.root}>
      <View style={styles.avatarWrap}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {avatarBlobUrl ? (
            <Image source={{ uri: avatarBlobUrl }} style={styles.image} contentFit="cover" />
          ) : (
            <Text variant="mixNumSmall" style={styles.initials}>
              {coachInitials({ firstName, lastName })}
            </Text>
          )}
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={theme.colors.onAct} />
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('editProfile.photo.change')}
          disabled={busy}
          onPress={onChange}
          style={styles.badge}
        >
          <SymbolView name="camera" tintColor={theme.colors.onAct} size={theme.sizes.stepGlyph} />
        </Pressable>
      </View>
      {avatarBlobUrl ? (
        <Button label={t('editProfile.photo.remove')} variant="destructive" disabled={busy} onPress={onRemove} />
      ) : null}
      {failure ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert" style={styles.centered}>
          {t(`editProfile.photo.errors.${failure}`)}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    avatarWrap: {
      width: theme.sizes.editAvatar,
      height: theme.sizes.editAvatar,
    },
    avatar: {
      width: theme.sizes.editAvatar,
      height: theme.sizes.editAvatar,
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
    busy: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.act,
      opacity: theme.opacity.busyOverlay,
    },
    badge: {
      position: 'absolute',
      right: -theme.spacing.xxs,
      bottom: -theme.spacing.xxs,
      width: theme.sizes.editAvatarBadge,
      height: theme.sizes.editAvatarBadge,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.act,
    },
    centered: {
      textAlign: 'center',
    },
  });
