import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { MESSAGE_MAX_LENGTH } from '@/api/conversations';
import type { ChatImage } from '@/api/conversations';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ComposerProps = {
  draft: string;
  onChangeDraft: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  /** Shown above the field when the last send failed; the draft and image are still in place. */
  failed: boolean;
  /** The picked image waiting to be sent with the next message. */
  image: ChatImage | null;
  onPickImage: () => void;
  onRemoveImage: () => void;
  /** Off for a chat the client cannot write images to. */
  imageEnabled: boolean;
};

/** Camera button, message field and send button. The draft and image stay until the server has taken them. */
export function Composer({
  draft,
  onChangeDraft,
  onSend,
  sending,
  failed,
  image,
  onPickImage,
  onRemoveImage,
  imageEnabled,
}: ComposerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const canSend = (draft.trim().length > 0 || image !== null) && !sending;

  return (
    <View style={styles.wrap}>
      {failed ? (
        <Text variant="mixSub" color="redI" accessibilityLiveRegion="polite">
          {t('chat.sendFailed')}
        </Text>
      ) : null}
      {image ? (
        <View style={styles.preview}>
          <Image source={{ uri: image.uri }} contentFit="cover" style={styles.thumb} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.image.remove')}
            disabled={sending}
            onPress={onRemoveImage}
            style={styles.remove}
          >
            <SymbolView name="xmark" weight="semibold" tintColor={theme.colors.onAct} size={theme.sizes.chipRemoveGlyph} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.image.add')}
          accessibilityState={{ disabled: !imageEnabled || sending }}
          disabled={!imageEnabled || sending}
          onPress={onPickImage}
          style={[styles.round, styles.camera, (!imageEnabled || sending) && styles.disabled]}
        >
          <SymbolView name="camera" weight="medium" tintColor={theme.colors.rI} size={theme.sizes.searchFabGlyph} />
        </Pressable>
        <TextInput
          value={draft}
          onChangeText={onChangeDraft}
          placeholder={t('chat.composerPlaceholder')}
          placeholderTextColor={theme.colors.mu}
          maxLength={MESSAGE_MAX_LENGTH}
          multiline
          style={[theme.typography.mixInput, styles.input]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={onSend}
          style={[styles.round, styles.send, !canSend && styles.disabled]}
        >
          <SymbolView name="paperplane" weight="medium" tintColor={theme.colors.onAccent} size={theme.sizes.searchFabGlyph} />
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      gap: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.sm,
    },
    round: {
      width: theme.sizes.mixButtonFull,
      height: theme.sizes.mixButtonFull,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    camera: {
      backgroundColor: theme.colors.rT,
    },
    send: {
      backgroundColor: theme.colors.red,
    },
    disabled: {
      opacity: theme.opacity.disabled,
    },
    input: {
      flex: 1,
      minHeight: theme.sizes.mixButtonFull,
      maxHeight: theme.sizes.messageField,
      paddingHorizontal: theme.spacing.xl,
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.md,
      borderRadius: theme.radii.mixOption + theme.spacing.xxs,
      backgroundColor: theme.colors.soft,
      color: theme.colors.ink,
    },
    preview: {
      alignSelf: 'flex-start',
    },
    thumb: {
      width: theme.sizes.noteRowThumbWidth,
      height: theme.sizes.noteRowThumbHeight,
      borderRadius: theme.radii.md,
    },
    remove: {
      position: 'absolute',
      top: theme.spacing.xxs,
      right: theme.spacing.xxs,
      width: theme.sizes.noteRowRemove,
      height: theme.sizes.noteRowRemove,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.act,
    },
  });
