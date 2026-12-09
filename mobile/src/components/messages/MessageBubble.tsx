import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type MessageBubbleProps = {
  text: string;
  /** Sent by the signed-in client: right-aligned and filled with the brand red. */
  own: boolean;
  /** Signed URL of the attached image, when the message has one. */
  imageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
};

/** Ratio used when the sender did not report the image size. */
const FALLBACK_RATIO = 1;

export function MessageBubble({ text, own, imageUrl, imageWidth, imageHeight }: MessageBubbleProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const ratio = imageWidth && imageHeight ? imageWidth / imageHeight : FALLBACK_RATIO;

  return (
    <View style={[styles.bubble, own ? styles.own : styles.other, imageUrl ? styles.withImage : null]}>
      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          accessibilityLabel={t('chat.image.attached')}
          contentFit="cover"
          style={[styles.image, { aspectRatio: ratio }]}
        />
      ) : null}
      {text ? (
        <Text variant="mixBody" style={[styles.text, { color: own ? theme.colors.onAccent : theme.colors.ink }]}>
          {text}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    bubble: {
      maxWidth: '82%',
      borderRadius: theme.radii.mixOption,
      overflow: 'hidden',
    },
    own: {
      alignSelf: 'flex-end',
      borderBottomRightRadius: theme.radii.xs,
      backgroundColor: theme.colors.red,
    },
    other: {
      alignSelf: 'flex-start',
      borderBottomLeftRadius: theme.radii.xs,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    withImage: {
      width: '70%',
    },
    image: {
      width: '100%',
    },
    text: {
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.md,
    },
  });
