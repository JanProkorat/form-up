import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { Conversation } from '@/api/conversations';
import { ConversationRow } from '@/components/messages/ConversationRow';
import { hasPendingInvite } from '@/components/messages/format';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { MixHeader } from '@/components/MixHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { TabFade } from '@/components/TabFade';
import { Text } from '@/components/Text';
import { RoundButton } from '@/components/ui';
import { useConversations } from '@/hooks/useConversations';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const byRecency = (a: Conversation, b: Conversation) =>
  Date.parse(b.lastMessageAt ?? '') - Date.parse(a.lastMessageAt ?? '') || 0;

export default function MessagesScreen() {
  return (
    <TabFade>
      <MessagesContent />
    </TabFade>
  );
}

function MessagesContent() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const conversations = useConversations();
  const { data, isPending, refetch } = conversations;
  const [showFormer, setShowFormer] = useState(false);
  const barClearance = theme.sizes.tabBar + theme.sizes.tabBarBottom + theme.spacing.xxl;

  const rows = (data ?? []).filter((conversation) => conversation.id);
  // Open invites go first, including one from a past coach, which would otherwise be folded away.
  const invites = rows.filter((conversation) => hasPendingInvite(conversation.cooperation)).sort(byRecency);
  const isInvite = (conversation: Conversation) => hasPendingInvite(conversation.cooperation);
  const active = [
    ...invites,
    ...rows.filter((conversation) => !conversation.isFormer && !isInvite(conversation)).sort(byRecency),
  ];
  const former = rows.filter((conversation) => conversation.isFormer && !isInvite(conversation)).sort(byRecency);

  const open = (conversation: Conversation) => {
    if (conversation.id) router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
  };

  const renderGroup = (group: Conversation[]) =>
    group.map((conversation) => (
      <ConversationRow key={conversation.id} conversation={conversation} onPress={() => open(conversation)} />
    ));

  if (isOfflineEmpty(conversations)) {
    return <PlanState kind="offline" />;
  }

  return (
    <Screen
      scroll
      collapseTabBar
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={barClearance}
      contentStyle={styles.content}
    >
      <MixHeader
        title={t('tabs.messages')}
        trailing={
          <RoundButton icon="plus" label={t('messages.compose')} onPress={() => router.push('/coach-search')} />
        }
      />
      <OfflineBanner />

      {isPending ? (
        <ActivityIndicator color={theme.colors.mu} style={styles.status} />
      ) : showsError(conversations) ? (
        <Pressable accessibilityRole="button" onPress={() => void refetch()} style={styles.status}>
          <Text variant="mixBody" color="mu">
            {t('messages.error')}
          </Text>
        </Pressable>
      ) : rows.length === 0 ? (
        <View style={styles.status}>
          <Text variant="mixRowTitle">{t('messages.empty.title')}</Text>
          <Text variant="mixBody" color="mu" style={styles.centered}>
            {t('messages.empty.body')}
          </Text>
        </View>
      ) : (
        <>
          {renderGroup(active)}
          {former.length > 0 ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showFormer }}
                onPress={() => setShowFormer(!showFormer)}
                style={({ pressed }) => [styles.past, pressed && styles.pressed]}
              >
                <SymbolView name="clock" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.paymentGlyph} />
                <Text variant="mixRowTitle" color="mu" style={styles.pastTitle}>
                  {t('messages.pastCoaches')}
                </Text>
                <Text variant="mixSectionLabel" color="mu">
                  {String(former.length)}
                </Text>
              </Pressable>
              {showFormer ? renderGroup(former) : null}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    status: {
      gap: theme.spacing.xs,
      paddingVertical: theme.spacing.huge,
      alignItems: 'center',
    },
    centered: {
      textAlign: 'center',
    },
    past: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      minHeight: theme.sizes.mixButtonFull + theme.spacing.xxxl,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.borderStrong,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    pastTitle: {
      flex: 1,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
  });
