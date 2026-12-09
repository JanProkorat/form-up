import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { Collaboration } from '@/api/collaborations';
import { useConversations } from '@/hooks/useConversations';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { findConversation } from '../coachSteps';

type ChatButtonProps = {
  collaboration: Collaboration;
  /** First name of the coach, for the accessibility label. */
  name: string;
};

/** Round outlined button that opens the chat with this coach, or the chat list when there is none yet. */
export function ChatButton({ collaboration, name }: ChatButtonProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { data: conversations } = useConversations();

  const open = () => {
    const target = findConversation(conversations, collaboration);
    if (target?.id) router.push({ pathname: '/chat/[id]', params: { id: target.id } });
    else router.push('/messages');
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('today.progress.messageLabel', { name })}
      onPress={open}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <SymbolView name="bubble.left" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.bellGlyph} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
  });
