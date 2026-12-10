import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { PHOTO_NOTE_MAX_LENGTH } from '@/api/photos';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type PhotoRowStatus = 'idle' | 'uploading' | 'done' | 'failed';

type PhotoNoteRowProps = {
  uri: string;
  /** 1-based position, for the accessibility labels. */
  position: number;
  /** How the coach is named in the placeholder. */
  name: string;
  note: string;
  onChangeNote: (note: string) => void;
  /** Omit when the photo can no longer be taken back, such as once it is on the request. */
  onRemove?: () => void;
  status?: PhotoRowStatus;
  /** Why the photo failed; shown under the note. */
  error?: string | undefined;
  /** False while the photo is being sent: the note is read-only. */
  editable?: boolean;
};

/** A picked photo as a tile with its optional note below, a remove button, and the state of its upload. */
export function PhotoNoteRow({
  uri,
  position,
  name,
  note,
  onChangeNote,
  onRemove,
  status = 'idle',
  error,
  editable = true,
}: PhotoNoteRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.tile}>
      <View style={styles.thumb}>
        <Image
          source={{ uri }}
          style={styles.image}
          contentFit="cover"
          accessibilityLabel={t('photoRequest.once.photoLabel', { position })}
        />
        {status === 'uploading' ? (
          <View style={styles.overlay}>
            <ActivityIndicator color={theme.colors.onAct} />
          </View>
        ) : null}
        {status === 'done' ? (
          <View style={styles.badge} accessible accessibilityLabel={t('photoRequest.once.uploaded', { position })}>
            <SymbolView name="checkmark" weight="bold" tintColor={theme.colors.onAccent} size={theme.sizes.mixStatusDotGlyph} />
          </View>
        ) : null}
        {onRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('photoRequest.once.removeLabel', { position })}
            disabled={!editable}
            hitSlop={theme.spacing.xs}
            onPress={onRemove}
            style={styles.remove}
          >
            <SymbolView name="xmark" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.mixCloseGlyph} />
          </Pressable>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={`${t('photoRequest.once.noteLabel')} ${position}`}
        multiline
        editable={editable && status !== 'done'}
        value={note}
        onChangeText={onChangeNote}
        maxLength={PHOTO_NOTE_MAX_LENGTH}
        placeholder={t('photoRequest.once.notePlaceholder', { name })}
        placeholderTextColor={theme.colors.mu}
        selectionColor={theme.colors.ink}
        textAlignVertical="top"
        style={[styles.field, error ? styles.fieldInvalid : null]}
      />
      {error ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tile: {
      width: '48%',
      gap: theme.spacing.xs,
    },
    thumb: {
      aspectRatio: 3 / 4,
      borderRadius: theme.radii.mixHero,
      overflow: 'hidden',
      backgroundColor: theme.colors.soft,
    },
    image: {
      flex: 1,
    },
    overlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.act,
      opacity: theme.opacity.dimmed,
    },
    badge: {
      position: 'absolute',
      left: theme.spacing.md,
      bottom: theme.spacing.md,
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.done,
    },
    remove: {
      position: 'absolute',
      top: theme.spacing.md,
      right: theme.spacing.md,
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.sf,
    },
    field: {
      ...theme.typography.mixBody,
      minHeight: theme.sizes.mixInput,
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.mixOption,
      borderWidth: theme.sizes.border,
      borderColor: 'transparent',
      backgroundColor: theme.colors.soft,
      color: theme.colors.ink,
    },
    fieldInvalid: {
      borderColor: theme.colors.redI,
    },
  });
