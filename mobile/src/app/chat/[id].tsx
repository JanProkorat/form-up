import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInUp, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { classifyChatImageError } from '@/api/conversations';
import type { ChatImage } from '@/api/conversations';
import { getErrorStatus } from '@/api/errors';
import { ChatMessageKind } from '@/api/generated';
import { ChatEventCard } from '@/components/messages/ChatEventCard';
import { ChatEventLine } from '@/components/messages/ChatEventLine';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ChatHeader } from '@/components/messages/ChatHeader';
import { Composer } from '@/components/messages/Composer';
import { MessageBubble } from '@/components/messages/MessageBubble';
import { buildChatItems } from '@/components/messages/chatItems';
import type { ChatItem } from '@/components/messages/chatItems';
import { daySeparator } from '@/components/messages/format';
import { pickChatImage } from '@/components/messages/pickChatImage';
import type { ChatImageSource } from '@/components/messages/pickChatImage';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useConversationMessages, useRefreshConversationMessages } from '@/hooks/useConversationMessages';
import { useConversations } from '@/hooks/useConversations';
import { useMarkConversationRead } from '@/hooks/useMarkConversationRead';
import { useSendChatImage } from '@/hooks/useSendChatImage';
import { useSendMessage } from '@/hooks/useSendMessage';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useRealtimeEvent, useRealtimeReconnected } from '@/realtime/useRealtimeEvent';
import { useTheme } from '@/theme';
import { chatMotion } from '@/theme/motion';
import type { Theme } from '@/theme';

type NewMessagePayload = { conversationId?: string };

export default function ChatScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme, insets);
  const { id = '' } = useLocalSearchParams<{ id: string }>();

  const conversations = useConversations();
  const messagesQuery = useConversationMessages(id);
  const { messages, firstPageIds, loadOlder, isFetchingNextPage } = messagesQuery;
  const refreshMessages = useRefreshConversationMessages(id);
  const markRead = useMarkConversationRead(id);
  const send = useSendMessage(id);
  const sendImage = useSendChatImage(id);
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState<ChatImage | null>(null);

  const conversation = conversations.data?.find((candidate) => candidate.id === id);
  const participantId = conversation?.participant?.id;

  // The open chat re-reads the thread rather than appending: the push carries no event status.
  const refreshOpenChat = useCallback(() => {
    void refreshMessages();
  }, [refreshMessages]);
  useRealtimeEvent<NewMessagePayload>('newmessage', (payload) => {
    if (payload?.conversationId?.toLowerCase() === id.toLowerCase()) refreshOpenChat();
  });
  useRealtimeEvent('invitationcancelled', refreshOpenChat);
  useRealtimeEvent('clientrequestaccepted', refreshOpenChat);
  useRealtimeEvent('clientrequestrejected', refreshOpenChat);
  useRealtimeEvent('clientrequestcancelled', refreshOpenChat);
  useRealtimeEvent('clientrequestpackageproposed', refreshOpenChat);
  useRealtimeEvent('clientrequestproposalwithdrawn', refreshOpenChat);
  useRealtimeReconnected(refreshOpenChat);

  // Mark the chat read on open, and again whenever a refetch brings a newer unread incoming message.
  const unreadIncomingId = useMemo(() => {
    if (!participantId || !messages) return undefined;
    return messages.find(
      (message) =>
        message.kind !== ChatMessageKind.Event && message.senderId === participantId && message.isRead === false,
    )?.id;
  }, [messages, participantId]);
  const markedId = useRef<string | undefined>(undefined);
  const { mutate: markConversationRead } = markRead;
  useEffect(() => {
    if (!unreadIncomingId || markedId.current === unreadIncomingId) return;
    markedId.current = unreadIncomingId;
    markConversationRead(undefined, {
      // Let the next refetch try again when the request did not land.
      onError: () => {
        markedId.current = undefined;
      },
    });
  }, [unreadIncomingId, markConversationRead]);

  const items = useMemo(() => buildChatItems(messages ?? []), [messages]);

  // Ids present when the first page arrived (null until then); later ids are "new" and animate.
  // `known` lags one snapshot behind `messages`, so rows added by the latest update are not in it.
  const [tracked, setTracked] = useState<{
    messages: typeof messages;
    known: ReadonlySet<string> | null;
  }>({ messages: undefined, known: null });
  if (messages !== tracked.messages) {
    const idsOf = (list: NonNullable<typeof messages>) =>
      list.flatMap((message) => (message.id ? [message.id] : []));
    setTracked({
      messages,
      known: !messages
        ? tracked.known
        : tracked.messages
          ? new Set([...(tracked.known ?? []), ...idsOf(tracked.messages)])
          : new Set(idsOf(messages)),
    });
  }
  const knownIds = tracked.known;

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const choosePhoto = async (source: ChatImageSource) => {
    const result = await pickChatImage(source);
    if (result.kind === 'picked') setImage(result.image);
    else if (result.kind === 'denied') Alert.alert(t('chat.image.denied.title'), t('chat.image.denied.body'));
  };

  const onPickImage = () => {
    Alert.alert(t('chat.image.add'), undefined, [
      { text: t('chat.image.camera'), onPress: () => void choosePhoto('camera') },
      { text: t('chat.image.library'), onPress: () => void choosePhoto('library') },
      { text: t('chat.image.cancel'), style: 'cancel' },
    ]);
  };

  const onSend = () => {
    const text = draft.trim();
    if (image) {
      if (sendImage.isPending) return;
      sendImage.mutate(
        { image, text },
        {
          onSuccess: () => {
            setImage(null);
            setDraft((current) => (current.trim() === text ? '' : current));
          },
          onError: (error) => {
            const failure = classifyChatImageError(error);
            Alert.alert(t(`chat.image.errors.${failure}.title`), t(`chat.image.errors.${failure}.body`));
          },
        },
      );
      return;
    }
    if (!text || send.isPending) return;
    send.mutate(text, {
      // Clear the field only when the user has not typed on since pressing send.
      onSuccess: () => setDraft((current) => (current.trim() === text ? '' : current)),
    });
  };

  const notFound =
    getErrorStatus(messagesQuery.error) === 404 || (conversations.isSuccess && !conversation);

  if (notFound) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text variant="mixCardTitle">{t('chat.notFound.title')}</Text>
        <Text variant="mixBody" color="mu" style={styles.centerText}>
          {t('chat.notFound.body')}
        </Text>
        <Button label={t('chat.notFound.back')} variant="soft" onPress={leave} />
      </View>
    );
  }

  const loadFailed = showsError(messagesQuery) || showsError(conversations);
  const notSaved = isOfflineEmpty(messagesQuery) || isOfflineEmpty(conversations);
  const loading = !loadFailed && (!conversation || messages === undefined);
  const readOnly = conversation?.isFormer === true;
  const locked = conversation?.isSendLocked === true;

  const renderItem = ({ item }: { item: ChatItem }) => {
    const own = item.message.senderId !== participantId;
    const messageId = item.message.id;
    // Only newest-page rows that arrived after the first page was shown animate in; older pages do not.
    const isNew =
      knownIds !== null && !!messageId && firstPageIds.has(messageId) && !knownIds.has(messageId);
    return (
      <Animated.View
        entering={
          isNew
            ? FadeInUp.springify()
                .damping(chatMotion.spring.damping)
                .stiffness(chatMotion.spring.stiffness)
                .mass(chatMotion.spring.mass)
                .reduceMotion(ReduceMotion.System)
            : undefined
        }
        style={styles.item}
      >
        {item.dayStart ? (
          <Text variant="mixSectionLabel" color="mu" style={styles.separator}>
            {daySeparator(t, i18n.language, item.message.timestamp)}
          </Text>
        ) : null}
        {item.kind === 'card' ? (
          conversation ? (
            <ChatEventCard
              conversation={conversation}
              message={item.message}
              own={own}
            />
          ) : null
        ) : item.kind === 'line' ? (
          <ChatEventLine
            message={item.message}
            cardKind={item.cardKind}
            coachName={conversation?.participant?.name ?? ''}
          />
        ) : (
          <MessageBubble
            text={item.message.text ?? ''}
            own={own}
            imageUrl={item.message.imageUrl}
            imageWidth={item.message.imageWidth}
            imageHeight={item.message.imageHeight}
          />
        )}
      </Animated.View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <ChatHeader
          name={conversation?.participant?.name}
          roles={conversation?.participant?.roles}
          onBack={leave}
        />
        <OfflineBanner />
      </View>

      {notSaved ? (
        <View style={styles.center}>
          <Text variant="mixCardTitle" style={styles.centerText}>
            {t('offline.notSaved.title')}
          </Text>
          <Text variant="mixBody" color="mu" style={styles.centerText}>
            {t('offline.notSaved.body')}
          </Text>
        </View>
      ) : loadFailed ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void messagesQuery.refetch();
            void conversations.refetch();
          }}
          style={styles.center}
        >
          <Text variant="mixBody" color="mu" style={styles.centerText}>
            {t('chat.loadError')}
          </Text>
        </Pressable>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.colors.mu} />
        </View>
      ) : (
        <Animated.FlatList
          // Items are newest first; inverting keeps the latest message at the bottom.
          inverted
          itemLayoutAnimation={LinearTransition.springify()
            .damping(chatMotion.spring.damping)
            .stiffness(chatMotion.spring.stiffness)
            .mass(chatMotion.spring.mass)
            .reduceMotion(ReduceMotion.System)}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onEndReached={loadOlder}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isFetchingNextPage ? <ActivityIndicator color={theme.colors.mu} style={styles.pageLoader} /> : undefined
          }
          ListEmptyComponent={
            <Text variant="mixBody" color="mu" style={[styles.centerText, styles.empty]}>
              {t('chat.empty')}
            </Text>
          }
        />
      )}

      <View style={styles.footer}>
        {readOnly || locked ? (
          <Text variant="mixSub" color="mu" style={styles.centerText}>
            {readOnly ? t('chat.readOnly') : t('chat.locked')}
          </Text>
        ) : (
          <Composer
            draft={draft}
            onChangeDraft={setDraft}
            onSend={onSend}
            sending={send.isPending || sendImage.isPending}
            failed={send.isError || sendImage.isError}
            image={image}
            onPickImage={onPickImage}
            onRemoveImage={() => setImage(null)}
            imageEnabled={!readOnly && !locked}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: Theme, insets: EdgeInsets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    header: {
      gap: theme.spacing.md,
      paddingTop: insets.top + theme.spacing.safeAreaGap,
      paddingHorizontal: theme.spacing.xxl,
      paddingBottom: theme.spacing.md,
    },
    list: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
      // Room for the card shadow's blur, which the list would otherwise clip.
      paddingVertical: theme.spacing.xxl,
    },
    item: {
      gap: theme.spacing.md,
    },
    separator: {
      alignSelf: 'center',
      paddingTop: theme.spacing.xs,
    },
    footer: {
      paddingTop: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
      paddingBottom: Math.max(insets.bottom, theme.spacing.xl),
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.xxl,
    },
    centerText: {
      textAlign: 'center',
    },
    pageLoader: {
      padding: theme.spacing.md,
    },
    empty: {
      // The list is inverted, so the empty note is flipped back upright.
      transform: [{ scaleY: -1 }],
    },
  });
