import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { ChatEventType } from '@/api/generated';
import type { ChatMessage } from '@/api/conversations';
import { firstName } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { ChatCardKind } from './chatItems';
import { listTime } from './format';

type ChatEventLineProps = {
  message: ChatMessage;
  cardKind: ChatCardKind;
  /** Full name of the coach. */
  coachName: string;
};

/** The client answers an invite or a proposal; the coach answers a request. A withdrawal is the opposite party's. */
const clientActs = (cardKind: ChatCardKind, event: ChatEventType | undefined): boolean => {
  if (event === ChatEventType.Withdrawn) return cardKind === 'request';
  return cardKind !== 'request';
};

const GLYPHS: Partial<Record<ChatEventType, SFSymbol>> = {
  [ChatEventType.Accepted]: 'checkmark',
  [ChatEventType.Declined]: 'xmark',
  [ChatEventType.Withdrawn]: 'minus.circle',
};

/** One quiet centred line for an answer to an invite, request or proposal: who did what, and when. */
export function ChatEventLine({ message, cardKind, coachName }: ChatEventLineProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const event = message.eventType;
  if (!event || !(event in GLYPHS)) return null;

  const you = clientActs(cardKind, event);
  const actor = you ? t('chat.line.you') : firstName(coachName);
  const sentence = t(`chat.line.${cardKind}.${event}`, { actor });
  const at = listTime(t, i18n.language, message.timestamp);
  // The actor is set in the heavier weight; the rest of the sentence stays quiet.
  const lead = sentence.startsWith(actor) ? actor : '';
  const rest = lead ? sentence.slice(lead.length) : sentence;
  const checked = event === ChatEventType.Accepted;

  return (
    <View style={styles.row} accessible accessibilityLabel={at ? `${sentence}, ${at}` : sentence}>
      <View style={styles.pill}>
        <SymbolView
          name={GLYPHS[event] ?? 'checkmark'}
          weight="semibold"
          tintColor={checked ? theme.colors.done : theme.colors.mu}
          size={theme.sizes.noteGlyph}
        />
        <Text variant="mixSub" color="mu" style={styles.text}>
          {lead ? (
            <Text variant="mixSubStrong" color="ink">
              {lead}
            </Text>
          ) : null}
          {rest}
          {at ? ` · ${at}` : ''}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      alignItems: 'center',
    },
    pill: {
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
      paddingVertical: theme.spacing.xs,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.soft,
    },
    text: {
      flexShrink: 1,
    },
  });
