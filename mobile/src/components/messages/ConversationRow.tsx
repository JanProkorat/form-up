import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Conversation } from '@/api/conversations';
import { ChatEventType } from '@/api/generated';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { MessageAvatar } from './MessageAvatar';
import { cooperationLabel, hasPendingInvite, listTime, readOnlyLine } from './format';

type ConversationRowProps = {
  conversation: Conversation;
  onPress: () => void;
};

/** Event types that have a `messages.eventPreview.*` key; others (e.g. ProposalSent) show the server text. */
const EVENT_PREVIEW_TYPES: ReadonlySet<ChatEventType> = new Set([
  ChatEventType.Invited,
  ChatEventType.Requested,
  ChatEventType.Accepted,
  ChatEventType.Declined,
  ChatEventType.Withdrawn,
]);

function previewText(t: ReturnType<typeof useTranslation>['t'], conversation: Conversation): string {
  const eventType = conversation.lastMessageEventType;
  // Server event text is written for the coach, so a known event type uses the localized client wording.
  const eventPreview =
    eventType && EVENT_PREVIEW_TYPES.has(eventType) ? t(`messages.eventPreview.${eventType}`) : '';
  const text = eventPreview || (conversation.lastMessage?.trim() ?? '');
  const body =
    text ||
    (conversation.lastMessageHasImage ? t('messages.photo') : '');
  return conversation.lastMessageIsOwn && body ? t('messages.you', { text: body }) : body;
}

/** One conversation card of the Messages list; an active coach shows the unread style, a past coach is read only. */
export function ConversationRow({ conversation, onPress }: ConversationRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const name = conversation.participant?.name ?? '';
  const roles = conversation.participant?.roles;
  const unread = conversation.unreadCount ?? 0;
  const isUnread = unread > 0;
  // A past coach's open invite is a live thing to answer, so it is drawn like an active conversation.
  const former = conversation.isFormer === true && !hasPendingInvite(conversation.cooperation);

  const label = former ? null : cooperationLabel(t, conversation.cooperation);
  const time = former ? '' : listTime(t, i18n.language, conversation.lastMessageAt);
  const sub = former
    ? readOnlyLine(t, i18n.language, conversation.endedAt)
    : (label ?? previewText(t, conversation));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        former
          ? `${name}. ${sub}`
          : `${isUnread ? `${t('messages.unreadCount', { count: unread })}. ` : ''}${t('messages.openChat', { name })}`
      }
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.row}>
          <MessageAvatar name={name} roles={roles} size={theme.sizes.coachCardAvatar} muted={former} />
          <View style={styles.copy}>
            <Text variant="mixRowTitle" color={former ? 'mu' : 'ink'} numberOfLines={1}>
              {name}
            </Text>
            {sub ? (
              <Text
                variant={isUnread || label ? 'mixBodyStrong' : 'mixSub'}
                color={isUnread || label ? 'ink' : 'mu'}
                numberOfLines={1}
              >
                {sub}
              </Text>
            ) : null}
          </View>
          <View style={styles.meta}>
            {time ? (
              <Text variant="mixSectionLabel" color="mu">
                {time}
              </Text>
            ) : null}
            {isUnread ? (
              <View style={styles.badge}>
                <Text variant="mixPill" color="onAccent">
                  {unread > 99 ? '99+' : String(unread)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    card: {
      paddingVertical: theme.spacing.xl,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    meta: {
      alignItems: 'flex-end',
      gap: theme.spacing.xs,
    },
    badge: {
      minWidth: theme.sizes.countBadge,
      height: theme.sizes.countBadge,
      paddingHorizontal: theme.spacing.snug,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.red,
    },
  });
